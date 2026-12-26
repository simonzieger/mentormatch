import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx-js-style";
import { match, resolveConfig } from "../engine";
import { autoMap, detectRole } from "./columns";
import { DEFAULT_MAIL_SETTINGS, PLACEHOLDERS, buildDrafts, emlZip, mailtoUrl, render, templateProblems, toEml, type TemplateKind } from "./email";
import { buildWorkbook, workbookBytes } from "./exporter";
import { strFromU8, unzipSync } from "fflate";
import { guessRoundStart, readSheet, toPeople } from "./importer";
import { matchRound, nextState, planMails, readState } from "./rounds";
import { MENTEE_HEADERS, MENTOR_HEADERS, makeSample } from "./sample";

function toBuffer(rows: unknown[][]): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), "S");
  const u8 = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return u8;
}

describe("columns", () => {
  it("maps every column of the Confluence export", () => {
    const mentee = autoMap(MENTEE_HEADERS, "mentee");
    expect(MENTEE_HEADERS[mentee.gender]).toBe("Gender *");
    expect(MENTEE_HEADERS[mentee.wantsSameGender]).toMatch(/mentor of your gender/);
    expect(MENTEE_HEADERS[mentee.homeCountry]).toBe("Country of home university *");
    expect(Object.keys(mentee)).toHaveLength(MENTEE_HEADERS.length);
    const mentor = autoMap(MENTOR_HEADERS, "mentor");
    expect(MENTOR_HEADERS[mentor.capacity]).toMatch(/number of mentees/);
    expect(MENTOR_HEADERS[mentor.preferredCountry]).toBe("Preferred mentee country");
    expect(Object.keys(mentor)).toHaveLength(MENTOR_HEADERS.length);
  });
  it("detects the role", () => {
    expect(detectRole(MENTEE_HEADERS)).toBe("mentee");
    expect(detectRole(MENTOR_HEADERS)).toBe("mentor");
  });
  it("maps internal ConfiForms field names", () => {
    const m = autoMap(["firstname", "familyname", "email", "hobby1", "lang1", "subjectarea", "arrivaldate"], "mentee");
    expect(Object.keys(m).sort()).toEqual(["arrivalDate", "email", "firstName", "hobby1", "language1", "lastName", "subjectArea"]);
  });
});

describe("import -> match -> export", () => {
  const sample = makeSample();
  const mentorSheet = readSheet("mentors.xlsx", toBuffer(sample.mentors));
  const menteeSheet = readSheet("mentees.xlsx", toBuffer(sample.mentees));

  it("filters the old round and duplicates", () => {
    const all = toPeople(menteeSheet, "mentee", null);
    const since = guessRoundStart(all.allDates);
    expect(since?.getMonth()).toBeGreaterThanOrEqual(4); // May or later
    const current = toPeople(menteeSheet, "mentee", since);
    expect(current.filteredByDate).toBe(18);
    expect(current.duplicates).toBe(1);
    expect(current.people).toHaveLength(62);
    expect(current.people.every((p) => p.field)).toBe(true);
  });

  it("runs the whole pipeline", () => {
    const sinceMentor = guessRoundStart(toPeople(mentorSheet, "mentor", null).allDates);
    const sinceMentee = guessRoundStart(toPeople(menteeSheet, "mentee", null).allDates);
    const mentors = toPeople(mentorSheet, "mentor", sinceMentor).people;
    const mentees = toPeople(menteeSheet, "mentee", sinceMentee).people;
    expect(mentors).toHaveLength(46);
    const result = match({ mentors, mentees });
    expect(result.pairs.length).toBeGreaterThan(40);
    const rm = matchRound(null, mentors, mentees, resolveConfig());
    const plan = planMails(null, rm.ctx, rm.pairs, rm.activeMentors, rm.activeMentees);
    const state = nextState(null, rm.ctx, mentors, mentees, rm.pairs, plan, sinceMentee);
    const wb = buildWorkbook({ mentors, mentees, ...result, config: resolveConfig(), since: sinceMentee, state, firstRound: rm.ctx.firstRound });
    const bytes = workbookBytes(wb);
    const back = XLSX.read(bytes, { type: "array" });
    expect(back.SheetNames).toEqual(["Matches", "Mentees without match", "Mentors without match", "Mentor places", "Status", "Rounds", "Settings"]);
    const rowsOf = (name: string) => XLSX.utils.sheet_to_json<Record<string, unknown>>(back.Sheets[name]);
    expect(rowsOf("Mentees without match")).toHaveLength(result.unmatchedMentees.length);
    expect(rowsOf("Mentors without match")).toHaveLength(result.unmatchedMentors.length);
    expect(rowsOf("Mentor places")).toHaveLength(mentors.length);
    const free = rowsOf("Mentor places").map((r) => Number(r.Free));
    expect(free).toEqual([...free].sort((a, b) => b - a)); // free places first
    expect(readState(bytes.buffer as ArrayBuffer)?.people.size).toBe(mentors.length + mentees.length);
    // The header row stays visible while scrolling (frozen pane, set in the finished file).
    const files = unzipSync(bytes);
    for (const n of Object.keys(files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))) expect(strFromU8(files[n])).toContain('state="frozen"');

    const drafts = buildDrafts(DEFAULT_MAIL_SETTINGS, mentors, mentees, result.pairs,
      result.unmatchedMentees.map((u) => u.id), result.unmatchedMentorIds);
    expect(drafts.length).toBe(result.pairs.length + result.unmatchedMentees.length + result.unmatchedMentorIds.length);
    expect(drafts[0].body).not.toContain("{{");
    expect(mailtoUrl(drafts[0], ";")).toMatch(/^mailto:[^?]+%40example\.org;/);
    expect(toEml(drafts[0])).toContain("X-Unsent: 1");
    expect(emlZip(drafts).length).toBeGreaterThan(1000);
  });
});

describe("render", () => {
  it("replaces values and hides empty sections", () => {
    expect(render("Hi {{a}}{{#b}}, b={{b}}{{/b}}!", { a: "X", b: "" })).toBe("Hi X!");
    expect(render("Hi {{a}}{{#b}}, b={{b}}{{/b}}!", { a: "X", b: "Y" })).toBe("Hi X, b=Y!");
    expect(render("{{#b}}yes{{/b}}{{^b}}no{{/b}}", { b: "" })).toBe("no");
    expect(render("{{#b}}yes{{/b}}{{^b}}no{{/b}}", { b: "1" })).toBe("yes");
  });
});

describe("real BayernCollab CSV export", () => {
  const MENTOR_CSV = `"ID,Created By,Owned By,Created timestamp,Date created,Record Id,Timestamp,First name(s),""""""Family name (last name, surname)"""""",Gender,Birth date,Nationality,Email,Student status at TUM,Student status at TUM,Language 1,Language 2,Language 3,German skills,Hobby 1,Hobby 2,Hobby 3,Mentoring capacities,Availability,Gender match,German speaking mentor preference,Preferred mentee country,Additional information,mentors2018confirmation,Commitment"`;
  const MENTEE_CSV = `"ID,Created By,Owned By,Created timestamp,Date created,Record Id,First name(s),""""""Family name (last name, surname)"""""",Gender,Birth date,Nationality,Email,Country of home university,Home university,Hobby 1,Hobby 2,Hobby 3,Student status at TUM,Student status at TUM,Language 1,Language 2,Language 3,German speaking mentor preference,Availability,Gender match,Additional information,mentees2018confirmation"`;
  const enc = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

  it("reads the wrapped header line and maps all needed columns", () => {
    const mentor = readSheet("export.csv", enc(MENTOR_CSV));
    expect(mentor.role).toBe("mentor");
    expect(mentor.headers).toHaveLength(30);
    expect(mentor.headers[8]).toBe("Family name (last name, surname)");
    const m = mentor.mapping;
    for (const k of ["firstName", "lastName", "email", "gender", "capacity", "availableFrom", "germanSkills", "preferredCountry", "registeredAt", "hobby1", "language1", "studyProgram", "subjectArea"])
      expect(m[k], k).toBeTypeOf("number");
    const mentee = readSheet("export.csv", enc(MENTEE_CSV));
    expect(mentee.role).toBe("mentee");
    for (const k of ["arrivalDate", "wantsSameGender", "wantsGermanSpeaker", "homeCountry", "homeUniversity", "studyProgram", "subjectArea"])
      expect(mentee.mapping[k], k).toBeTypeOf("number");
    expect(mentee.headers[mentee.mapping.arrivalDate]).toBe("Availability");
  });

  it("tells the two 'Student status at TUM' columns apart by their values", () => {
    const csv = [
      "First name(s),Family name,Email,Student status at TUM,Student status at TUM,Home university,Availability",
      "Ana,Silva,ana@example.org,Mathematics,MSc Mathematics in Data Science,USP,2026-09-20",
      "Wei,Li,wei@example.org,Informatics (Computer Science),Exchange studies at TUM CIT Informatics,Tsinghua,2026-10-01",
    ].join("\r\n");
    const s = readSheet("x.csv", enc(csv));
    expect(s.mapping.subjectArea).toBe(3);
    expect(s.mapping.studyProgram).toBe(4);
    const people = toPeople(s, "mentee", null).people;
    expect(people.map((p) => [p.field, p.level])).toEqual([["mathematics", "msc"], ["informatics", "exchange"]]);
  });

  it("reads semicolon CSV from German Excel", () => {
    const s = readSheet("x.csv", enc("Vorname;Nachname;Email;Hobby 1\nAnna;Huber;a@example.org;dancing"));
    expect(s.headers).toEqual(["Vorname", "Nachname", "Email", "Hobby 1"]);
    expect(s.rows[0][3]).toBe("dancing");
  });
});

describe("BayernCollab export format (invented rows, real column layout)", () => {
  const load = (name: string) => {
    const b = readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
    return readSheet(name, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  };
  const mentorSheet = load("bayerncollab-mentors.csv");
  const menteeSheet = load("bayerncollab-mentees.csv");

  it("reads mentors: German dates, epoch dates, capacity, comment prefix", () => {
    expect(mentorSheet.role).toBe("mentor");
    const [a, b] = toPeople(mentorSheet, "mentor", null).people;
    expect(a).toMatchObject({ email: "mentor1@example.org", field: "informatics", level: "bsc", capacity: 3, germanSkills: true });
    expect(a.birthDate?.toDateString()).toBe(new Date(1998, 9, 23).toDateString());
    expect(a.availableFrom?.toDateString()).toBe(new Date(2018, 3, 12).toDateString());
    expect(a.registeredAt?.getFullYear()).toBe(2017);
    expect(a.languages[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.hobbies).toEqual(["dancing", "photography", "board games / chess / card games"]);
    expect(b).toMatchObject({ preferredCountry: "Chile", capacity: 2 });
    expect(b.comments).toMatch(/^Happy to help/);
  });

  it("reads mentees: broken 'März' encoding, wishes, and asks for the unknown field code", () => {
    expect(menteeSheet.role).toBe("mentee");
    const r = toPeople(menteeSheet, "mentee", null);
    const [a] = r.people;
    expect(a.arrivalDate?.toDateString()).toBe(new Date(2018, 2, 28).toDateString());
    expect(a).toMatchObject({ homeCountry: "Brazil", wantsGermanSpeaker: true, wantsSameGender: false, field: null });
    expect(r.unknownFields).toEqual([{ key: "|1", label: "1", count: 2 }]);
    const mapped = toPeople(menteeSheet, "mentee", null, { "|1": "informatics" });
    expect(mapped.people.every((p) => p.field === "informatics")).toBe(true);
  });

  it("matches the four people once the field code is mapped", () => {
    const mentors = toPeople(mentorSheet, "mentor", null).people;
    const mentees = toPeople(menteeSheet, "mentee", null, { "|1": "informatics" }).people;
    const r = match({ mentors, mentees });
    expect(r.pairs).toHaveLength(2);
    expect(r.stats.mentorsWithSeveral).toBe(0);
  });
});

describe("semester suggestion", () => {
  it("maps the date of the main round to the semester", async () => {
    const { suggestSemester, semesterDiffers, semesterFromArrivals } = await import("./email");
    expect(semesterFromArrivals([new Date(2026, 8, 20), null, new Date(2026, 9, 1), new Date(2027, 0, 5)])).toBe("winter semester 2026/27");
    expect(semesterFromArrivals([new Date(2027, 2, 25), new Date(2027, 3, 2)])).toBe("summer semester 2027");
    expect(semesterFromArrivals([null])).toBeNull();
    expect(suggestSemester(new Date(2026, 7, 25))).toBe("winter semester 2026/27");
    expect(suggestSemester(new Date(2026, 9, 10))).toBe("winter semester 2026/27");
    expect(suggestSemester(new Date(2026, 11, 1))).toBe("summer semester 2027");
    expect(suggestSemester(new Date(2027, 1, 20))).toBe("summer semester 2027");
    expect(suggestSemester(new Date(2099, 8, 1))).toBe("winter semester 2099/00");
    expect(semesterDiffers("Winter  semester 2026/27", "winter semester 2026/27")).toBe(false);
    expect(semesterDiffers("winter semester 2025/26", "winter semester 2026/27")).toBe(true);
  });
});

describe("test mode", () => {
  it("sends every mail to one address and names the real recipients", async () => {
    const { toTestAddress } = await import("./email");
    const d = { id: "1", kind: "match" as const, to: ["a@x.org", "b@x.org"], cc: ["team@x.org"], from: "team@x.org", subject: "Hi", body: "Text", title: "A ↔ B" };
    const [t] = toTestAddress([d], " me@tum.de ");
    expect(t.to).toEqual(["me@tum.de"]);
    expect(t.cc).toEqual([]);
    expect(t.from).toBe("");
    expect(t.subject).toBe("[TEST] Hi");
    expect(t.body.startsWith("TEST – this mail would go to: a@x.org, b@x.org, CC team@x.org\n\nText")).toBe(true);
    expect(toTestAddress([d], "")).toEqual([d]);
  });
});

describe("saved templates", () => {
  it("keeps only changed templates, so new default texts reach every browser", async () => {
    const { customTemplates, DEFAULT_MAIL_SETTINGS: D } = await import("./email");
    const old = "Dear {{firstName}},\n\nthank you very much for your registration as a mentor for the {{program}} in the {{semester}}.\n\nFor now we have more mentors than mentees, so we could not give you a mentee. We are sorry!\nIf more mentees register later, we will contact you again – you do not need to do anything.\nYou are still very welcome at our monthly get-togethers.\n\nBest regards,\n{{signature}}";
    const mine = { subject: "My subject", body: "My text" };
    const kept = customTemplates({
      match: D.templates.match,
      mentorUnmatched: { subject: D.templates.mentorUnmatched.subject, body: old },
      menteeUnmatched: mine,
    });
    expect(kept).toEqual({ menteeUnmatched: mine });
  });
});

describe("new form: one export for both roles", () => {
  it("splits by role, filters by semester and reads all fields", async () => {
    const { makeFormSample } = await import("./sample");
    const { splitByRole, semestersIn, semesterKey } = await import("./importer");
    const sheet = readSheet("form.xlsx", toBuffer(makeFormSample()));
    const split = splitByRole(sheet)!;
    expect(split.mentor!.rows).toHaveLength(60); // the demo has one mentor and one mentee who registered twice
    expect(split.mentee!.rows).toHaveLength(80);
    expect([split.mentor!.replaced, split.mentee!.replaced]).toEqual([1, 1]);
    expect(split.mentor!.mapping).toHaveProperty("capacity");
    expect(split.mentee!.mapping).toHaveProperty("arrivalDate");
    expect(split.mentee!.mapping).toHaveProperty("semester");

    const sems = semestersIn([split.mentor, split.mentee]);
    expect(sems.map((x) => x.value)).toEqual(["Winter semester 2026/27", "Summer semester 2026"]);
    expect(semesterKey("WS 2026/27")! > semesterKey("Summer semester 2026")!).toBe(true);

    const mentors = toPeople(split.mentor!, "mentor", null, {}, new Set(), sems[0].value);
    const mentees = toPeople(split.mentee!, "mentee", null, {}, new Set(), sems[0].value);
    expect(mentors.people).toHaveLength(46);
    expect(mentees.people).toHaveLength(62);
    expect(mentees.filteredByDate).toBe(18);
    const m = mentees.people[0];
    expect(m.field).not.toBeNull();
    expect(m.level).toBe("unknown"); // mentees are not asked for their study program
    // Both date columns are in the one export: mentees must get "Arrival date", not the mentors' "Availability".
    expect(split.mentee!.headers[split.mentee!.mapping.arrivalDate]).toBe("Arrival date");
    expect(mentees.people.filter((p) => p.arrivalDate).length).toBeGreaterThan(50);
    expect(mentors.people.filter((p) => p.availableFrom).length).toBeGreaterThan(40);
    expect(mentors.people.filter((p) => p.level !== "unknown").length).toBeGreaterThan(30);
    expect(m.birthDate).toBeNull(); // the new form does not ask for it
    expect(mentors.people.some((p) => p.wantsSameGender)).toBe(true); // mentors can wish it too
    expect(mentees.people.every((p) => p.field !== null && p.studyProgram === "")).toBe(true); // mentees: no study program
    expect(mentors.people.every((p) => p.capacity >= 1 && p.capacity <= 3)).toBe(true);
    expect(mentees.people.some((p) => p.wantsSameGender)).toBe(true);
    expect(mentees.people.some((p) => !p.wantsSameGender)).toBe(true);
    const result = match({ mentors: mentors.people, mentees: mentees.people });
    expect(result.pairs.length).toBeGreaterThan(40);
  });

  it("keeps the old two exports working (no role column)", async () => {
    const { splitByRole } = await import("./importer");
    const sample = makeSample();
    expect(splitByRole(readSheet("mentors.xlsx", toBuffer(sample.mentors)))).toBeNull();
  });
});

describe("new form: export with field names and option ids", () => {
  it("reads the same people whether ConfiForms writes labels or ids", async () => {
    const { makeFormSample } = await import("./sample");
    const { FORM_FIELDS } = await import("./formSpec");
    const { splitByRole, semestersIn } = await import("./importer");
    const byLabel = makeFormSample();
    // The same export as ConfiForms may write it: field names as headers, option ids as values.
    const fields = [null, ...FORM_FIELDS];
    const byId = byLabel.map((row, r) =>
      row.map((v, c) => {
        const f = fields[c];
        if (!f) return r === 0 ? "created" : v;
        if (r === 0) return f.name;
        return f.options?.find(([, label]) => label === v)?.[0] ?? v;
      }),
    );
    const read = (rows: unknown[][]) => {
      const split = splitByRole(readSheet("form.xlsx", toBuffer(rows)))!;
      const sem = semestersIn([split.mentor, split.mentee])[0].value;
      return {
        sem,
        mentors: toPeople(split.mentor!, "mentor", null, {}, new Set(), sem).people,
        mentees: toPeople(split.mentee!, "mentee", null, {}, new Set(), sem).people,
      };
    };
    const a = read(byLabel);
    const b = read(byId);
    expect(b.sem).toBe("Winter semester 2026/27");
    expect(b.mentors).toHaveLength(a.mentors.length);
    expect(b.mentees).toHaveLength(a.mentees.length);
    for (const [x, y] of a.mentees.map((m, i) => [m, b.mentees[i]] as const)) {
      expect([y.email, y.field, y.level, y.gender, y.wantsSameGender, y.wantsGermanSpeaker]).toEqual([x.email, x.field, x.level, x.gender, x.wantsSameGender, x.wantsGermanSpeaker]);
      expect(y.hobbies).toEqual(x.hobbies);
      expect(y.languages.map((l) => l.toLowerCase())).toEqual(x.languages.map((l) => l.toLowerCase()));
    }
    for (const [x, y] of a.mentors.map((m, i) => [m, b.mentors[i]] as const)) {
      expect([y.capacity, y.germanSkills, y.field]).toEqual([x.capacity, x.germanSkills, x.field]);
    }
  });
});

describe("hobby and language lists of the new form", () => {
  it("reads the grouped hobby labels as plain hobbies, with their area", async () => {
    const { FORM_HOBBY_LABELS, FORM_LANGUAGES } = await import("./formSpec");
    const { fromFormId } = await import("./importer");
    const { hobbyArea, normalizeLanguages } = await import("../engine/normalize");
    expect(fromFormId("Sports – football / soccer")).toBe("football / soccer");
    expect(fromFormId("football-soccer")).toBe("football / soccer");
    for (const [hobby, label] of FORM_HOBBY_LABELS) expect(hobbyArea(hobby)).toBe(label.split(" – ")[0].toLowerCase());
    expect(hobbyArea("partying / going out")).toBe("social"); // not "culture" because of "art"
    expect(normalizeLanguages(["Chinese (Mandarin)", "Kannada"])).toEqual(["Chinese", "Kannada"]);
    expect(new Set(FORM_LANGUAGES).size).toBe(FORM_LANGUAGES.length);
  });
});

describe("register again to correct", () => {
  it("keeps only the last registration per semester and email, also across roles", async () => {
    const { splitByRole } = await import("./importer");
    const { FORM_ROLE } = await import("./sample");
    const headers = ["Created", "I register as", "Semester", "First name(s)", "Family name (last name, surname)", "Email", "Subject area affiliation"];
    const row = (d: string, role: string, sem: string, first: string, email: string) => [new Date(d), role, sem, first, "X", email, "Mathematics"];
    const sheet = {
      fileName: "f", headers, role: null, mapping: {},
      rows: [
        row("2026-08-01", FORM_ROLE.mentor, "winter-2026-27", "Anna", "anna@x.de"),
        row("2026-08-05", FORM_ROLE.mentee, "winter-2026-27", "Anna", "ANNA@x.de"), // changed her mind
        row("2026-08-02", FORM_ROLE.mentor, "winter-2026-27", "Ben", "ben@x.de"),
        row("2026-08-03", FORM_ROLE.mentor, "winter-2026-27", "Benjamin", "ben@x.de"), // corrected his name
        row("2027-01-10", FORM_ROLE.mentor, "summer-2027", "Anna", "anna@x.de"), // next semester: does not touch this one
      ],
    } as unknown as Parameters<typeof splitByRole>[0];
    const split = splitByRole(sheet)!;
    const names = (rows: unknown[][]) => rows.map((r) => `${r[3]} ${r[2]}`);
    expect(names(split.mentor!.rows)).toEqual(["Benjamin winter-2026-27", "Anna summer-2027"]);
    expect(names(split.mentee!.rows)).toEqual(["Anna winter-2026-27"]);
  });
});

describe("earlier default of the match mail", () => {
  it("is replaced by the new default, an own text is kept", async () => {
    const { customTemplates, DEFAULT_MAIL_SETTINGS: D } = await import("./email");
    const now = D.templates.match;
    const oldest = now.body
      .replace("{{#mentorStudyProgram}}, {{mentorStudyProgram}}{{/mentorStudyProgram}}", ", {{mentorStudyProgram}}")
      .replace("{{#menteeStudyProgram}}, {{menteeStudyProgram}}{{/menteeStudyProgram}}", ", {{menteeStudyProgram}}");
    expect(oldest).not.toBe(now.body);
    expect(customTemplates({ match: { ...now, body: oldest } })).toEqual({});
    expect(customTemplates({ match: { ...now, body: oldest + "\nP.S." } }).match).toBeTruthy();
  });
});


describe("typing errors in mail fields", () => {
  const known = ["firstName", "matched"];
  it("accepts all default texts", () => {
    for (const k of Object.keys(PLACEHOLDERS) as TemplateKind[]) {
      const t = DEFAULT_MAIL_SETTINGS.templates[k];
      expect(templateProblems(`${t.subject}\n${t.body}`, PLACEHOLDERS[k])).toEqual([]);
    }
  });
  it("finds unknown fields, single brackets and parts without an end", () => {
    expect(templateProblems("Dear {{firstname}},", known)).toEqual(["{{firstname}} is not a field"]);
    expect(templateProblems("Dear {{ firstName }},", known)).toHaveLength(1);
    expect(templateProblems("Dear {{firstName},", known)).toHaveLength(1);
    expect(templateProblems("{{#matched}}Hello", known)).toEqual(["the part {{#matched}} has no end {{/matched}}"]);
    expect(templateProblems("{{^matched}}a{{/matched}} {{#matched}}b{{/matched}} {{firstName}}", known)).toEqual([]);
  });
});
