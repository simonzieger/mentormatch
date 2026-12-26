import { describe, expect, it } from "vitest";
import {
  MinCostFlow,
  candidatesFor,
  candidatesForMentor,
  match,
  normalizeCountry,
  normalizeDate,
  normalizeField,
  normalizeLanguages,
  normalizeYesNo,
  normalizeComment,
  fixMojibake,
  scorePair,
  resolveConfig,
  type Field,
  type Mentee,
  type Mentor,
} from "./index";

import { shortageOf, withShortage, type Shortage } from "./types";
let n = 0;
function mentor(p: Partial<Mentor> = {}): Mentor {
  const id = p.id ?? `mentor${++n}@tum.de`;
  return {
    role: "mentor", id, email: id, firstName: "A", lastName: "B", gender: "female", birthDate: null,
    nationality: "Germany", field: "informatics", studyProgram: "MSc Informatics", level: "msc",
    languages: [], hobbies: [], comments: "", registeredAt: null,
    germanSkills: true, capacity: 1, preferredCountry: "", availableFrom: null, ...p,
  };
}
function mentee(p: Partial<Mentee> = {}): Mentee {
  const id = p.id ?? `mentee${++n}@uni.edu`;
  return {
    role: "mentee", id, email: id, firstName: "C", lastName: "D", gender: "male", birthDate: null,
    nationality: "Spain", field: "informatics", studyProgram: "MSc Informatics", level: "msc",
    languages: [], hobbies: [], comments: "", registeredAt: null,
    homeCountry: "Spain", homeUniversity: "UPM", wantsGermanSpeaker: false, wantsSameGender: false,
    arrivalDate: null, ...p,
  };
}
const field = (f: Field) => ({ field: f });

describe("normalize", () => {
  it("maps the odd Confluence country entries", () => {
    expect(normalizeCountry("England")).toBe("United Kingdom");
    expect(normalizeCountry("Holland")).toBe("Netherlands");
    expect(normalizeCountry("Main article: Names of the United States")).toBe("United States");
    expect(normalizeCountry("Chile")).toBe("Chile");
  });
  it("normalizes free-text languages and drops duplicates", () => {
    expect(normalizeLanguages(["Spanisch", "español (native)", "Mandarin, French", ""])).toEqual(["Spanish", "Chinese", "French"]);
  });
  it("reads fields from subject area or study program", () => {
    expect(normalizeField("Informatics (Computer Science)")).toBe("informatics");
    expect(normalizeField("Electrical and Computer Engineering")).toBe("ece");
    expect(normalizeField("", "MSc Mathematics in Data Science")).toBe("mathematics");
    expect(normalizeField("", "Exchange studies at TUM CIT Informatics")).toBe("informatics");
  });
  it("reads yes/no answers", () => {
    expect(normalizeYesNo("yes, I prefer a mentor of the same gender")).toBe(true);
    expect(normalizeYesNo("no, I am happy with a mentor of any gender")).toBe(false);
    expect(normalizeYesNo("ja")).toBe(true);
  });
  it("reads many date formats", () => {
    expect(normalizeDate("15.09.2026")?.getDate()).toBe(15);
    expect(normalizeDate("2026-09-15")?.getMonth()).toBe(8);
    expect(normalizeDate(46280)?.getFullYear()).toBe(2026); // Excel serial
    expect(normalizeDate(1789000000000)?.getFullYear()).toBe(2026); // epoch ms
    expect(normalizeDate("31.02.2026")).toBeNull();
  });
});

describe("scorePair", () => {
  const config = resolveConfig();
  it("blocks ECE with other fields", () => {
    expect(scorePair(mentor(field("ece")), mentee(field("informatics")), config).compatible).toBe(false);
  });
  it("allows Mathematics <-> Informatics with a penalty", () => {
    const s = scorePair(mentor(field("mathematics")), mentee(field("informatics")), config);
    expect(s.compatible).toBe(true);
    expect(s.reasons.some((r) => r.code === "crossField")).toBe(true);
  });
  it("blocks cross-field when it is switched off", () => {
    const c = resolveConfig({ crossFieldPairs: [] });
    expect(scorePair(mentor(field("mathematics")), mentee(field("informatics")), c).compatible).toBe(false);
  });
  it("rewards shared hobbies and languages, ignores English", () => {
    const s = scorePair(
      mentor({ hobbies: ["hiking / trekking"], languages: ["English", "Spanish"] }),
      mentee({ hobbies: ["hiking / trekking"], languages: ["English", "Spanish"] }),
      config,
    );
    expect(s.reasons.map((r) => r.code).sort()).toEqual(["hobby", "language", "sameProgram"]);
  });
  it("never pairs a person with themselves", () => {
    expect(scorePair(mentor({ email: "x@a.de" }), mentee({ email: "X@a.de" }), config).compatible).toBe(false);
    const r = match({ mentors: [mentor({ id: "same", email: "same" })], mentees: [mentee({ id: "same", email: "same" })] });
    expect(r.pairs).toHaveLength(0);
  });

  it("handles the same-gender wish as soft or hard rule", () => {
    const m = mentor({ gender: "male" });
    const e = mentee({ gender: "female", wantsSameGender: true });
    expect(scorePair(m, e, config).score).toBeLessThan(0);
    expect(scorePair(m, e, resolveConfig({ sameGenderHard: true })).compatible).toBe(false);
  });
});

describe("match", () => {
  it("matches same field before cross field", () => {
    const mi = mentor({ id: "inf", ...field("informatics") });
    const mm = mentor({ id: "math", ...field("mathematics") });
    const ei = mentee({ id: "e-inf", ...field("informatics") });
    const em = mentee({ id: "e-math", ...field("mathematics") });
    const r = match({ mentors: [mm, mi], mentees: [ei, em] });
    expect(r.pairs.map((p) => `${p.mentorId}-${p.menteeId}`).sort()).toEqual(["inf-e-inf", "math-e-math"]);
    expect(r.stats.crossField).toBe(0);
  });

  it("uses a cross-field match only if necessary", () => {
    const mm = mentor({ id: "math", ...field("mathematics") });
    const r = match({ mentors: [mm], mentees: [mentee({ id: "x", ...field("informatics") })] });
    expect(r.pairs).toHaveLength(1);
    expect(r.stats.crossField).toBe(1);
  });

  it("never matches ECE across fields", () => {
    const r = match({ mentors: [mentor(field("ece"))], mentees: [mentee(field("mathematics"))] });
    expect(r.pairs).toHaveLength(0);
    expect(r.unmatchedMentees[0].reason).toBe("noCompatibleMentor");
  });

  it("gives a mentor a 2nd mentee only if necessary", () => {
    const a = mentor({ id: "a", capacity: 3, hobbies: ["dancing"] });
    const b = mentor({ id: "b", capacity: 1 });
    const e1 = mentee({ id: "e1", hobbies: ["dancing"] });
    const e2 = mentee({ id: "e2", hobbies: ["dancing"] });
    let r = match({ mentors: [a, b], mentees: [e1, e2] });
    expect(r.stats.mentorsWithSeveral).toBe(0);
    expect(r.pairs).toHaveLength(2);

    const e3 = mentee({ id: "e3" });
    r = match({ mentors: [a, b], mentees: [e1, e2, e3] });
    expect(r.pairs).toHaveLength(3);
    expect(r.pairs.filter((p) => p.mentorId === "a")).toHaveLength(2);
  });

  it("prefers a cross-field match to a 2nd mentee (default) and can switch the order", () => {
    // Informatics mentor with capacity 2, free Mathematics mentor, two Informatics mentees.
    const inf = mentor({ id: "inf", capacity: 2, hobbies: ["dancing", "chess", "hiking"] });
    const math = mentor({ id: "math", ...field("mathematics") });
    const e1 = mentee({ id: "e1", hobbies: ["dancing", "chess", "hiking"] });
    const e2 = mentee({ id: "e2", hobbies: ["dancing", "chess", "hiking"] });
    let r = match({ mentors: [inf, math], mentees: [e1, e2] });
    expect(r.stats).toMatchObject({ matched: 2, crossField: 1, mentorsWithSeveral: 0 });
    r = match({ mentors: [inf, math], mentees: [e1, e2], config: { fallbackOrder: "secondMenteeFirst" } });
    expect(r.stats).toMatchObject({ matched: 2, crossField: 0, mentorsWithSeveral: 1 });
  });

  it("uses no cross-field match if a free same-field mentor exists, even with fewer shared hobbies", () => {
    const sameField = mentor({ id: "same" });
    const otherField = mentor({ id: "other", ...field("mathematics"), hobbies: ["dancing", "chess", "hiking"], languages: ["Spanish"] });
    const e = mentee({ hobbies: ["dancing", "chess", "hiking"], languages: ["Spanish"] });
    expect(match({ mentors: [otherField, sameField], mentees: [e] }).pairs[0].mentorId).toBe("same");
  });

  it("spreads load: two mentors with 2 mentees before one with 3", () => {
    const a = mentor({ id: "a", capacity: 3, hobbies: ["dancing"] });
    const b = mentor({ id: "b", capacity: 3 });
    const mentees = [1, 2, 3, 4].map((i) => mentee({ id: `e${i}`, hobbies: ["dancing"] }));
    const r = match({ mentors: [a, b], mentees });
    expect(r.pairs.filter((p) => p.mentorId === "a")).toHaveLength(2);
  });

  it("respects the mentor's capacity and reports full mentors", () => {
    const r = match({ mentors: [mentor({ capacity: 1 })], mentees: [mentee(), mentee()] });
    expect(r.pairs).toHaveLength(1);
    expect(r.unmatchedMentees[0].reason).toBe("allMentorsFull");
  });

  it("never gives one mentee two mentors", () => {
    const r = match({ mentors: [mentor({ capacity: 3 }), mentor({ capacity: 3 })], mentees: [mentee()] });
    expect(r.pairs).toHaveLength(1);
  });

  it("finds the global optimum, not the greedy one", () => {
    // Greedy would give e1 to A (score 24 vs 12), then e2 gets nobody good.
    const A = mentor({ id: "A", hobbies: ["dancing", "chess"] });
    const B = mentor({ id: "B", hobbies: ["dancing"] });
    const e1 = mentee({ id: "e1", hobbies: ["dancing", "chess"] });
    const e2 = mentee({ id: "e2", hobbies: ["chess"], languages: [] });
    const r = match({ mentors: [A, B], mentees: [e1, e2] });
    const total = r.pairs.reduce((s, p) => s + p.score, 0);
    for (const alt of [[["A", "e1"], ["B", "e2"]], [["A", "e2"], ["B", "e1"]]]) {
      const sum = alt.reduce((s, [m, e]) => {
        const mm = [A, B].find((x) => x.id === m)!;
        const ee = [e1, e2].find((x) => x.id === e)!;
        return s + scorePair(mm, ee, resolveConfig()).score;
      }, 0);
      expect(total).toBeGreaterThanOrEqual(sum);
    }
  });

  it("keeps locked pairs and avoids forbidden ones", () => {
    const a = mentor({ id: "a", hobbies: ["dancing"] });
    const b = mentor({ id: "b" });
    const e = mentee({ id: "e", hobbies: ["dancing"] });
    expect(match({ mentors: [a, b], mentees: [e] }).pairs[0].mentorId).toBe("a");
    expect(match({ mentors: [a, b], mentees: [e], forbidden: ["a|e"] }).pairs[0].mentorId).toBe("b");
    const locked = match({ mentors: [a, b], mentees: [e], locked: [{ mentorId: "b", menteeId: "e" }] });
    expect(locked.pairs[0]).toMatchObject({ mentorId: "b", locked: true });
  });

  it("ranks mentees for one mentor", () => {
    const m = mentor({ hobbies: ["dancing"] });
    const list = candidatesForMentor(m, [mentee({ id: "plain" }), mentee({ id: "ece", ...field("ece") }), mentee({ id: "fan", hobbies: ["dancing"] })]);
    expect(list.map((x) => x.mentee.id)).toEqual(["fan", "plain", "ece"]);
    expect(list[2].score.compatible).toBe(false);
  });

  it("ranks candidates for manual changes", () => {
    const good = mentor({ id: "good", hobbies: ["dancing"] });
    const ece = mentor({ id: "ece", ...field("ece") });
    const list = candidatesFor(mentee({ hobbies: ["dancing"] }), [ece, mentor(), good]);
    expect(list[0].mentor.id).toBe("good");
    expect(list.at(-1)!.score.compatible).toBe(false);
  });

  it("is fast enough for large rounds", () => {
    const fields: Field[] = ["informatics", "mathematics", "ece"];
    const hobbies = ["dancing", "chess", "hiking", "cooking", "football", "reading"];
    const mentors = Array.from({ length: 300 }, (_, i) =>
      mentor({ field: fields[i % 3], capacity: 1 + (i % 3), hobbies: [hobbies[i % 6], hobbies[(i * 7) % 6]] }));
    const mentees = Array.from({ length: 400 }, (_, i) =>
      mentee({ field: fields[(i * 5) % 3], hobbies: [hobbies[(i * 3) % 6]] }));
    const t = performance.now();
    const r = match({ mentors, mentees });
    expect(r.pairs).toHaveLength(400);
    expect(performance.now() - t).toBeLessThan(5000);
  });
});

describe("priority (late registrations)", () => {
  it("gives the place to the on-time mentee, even if the late one fits better", () => {
    const m = mentor({ id: "m", hobbies: ["dancing", "chess"] });
    const onTime = mentee({ id: "onTime" });
    const late = mentee({ id: "late", hobbies: ["dancing", "chess"] });
    const r = match({ mentors: [m], mentees: [late, onTime], menteePriority: { onTime: 0, late: 1 } });
    expect(r.pairs.map((p) => p.menteeId)).toEqual(["onTime"]);
  });

  it("never loses a match because of priority", () => {
    // on-time fits both mentors, late fits only m1: both must get a mentor.
    const m1 = mentor({ id: "m1", hobbies: ["dancing"] });
    const m2 = mentor({ id: "m2", ...field("mathematics") });
    const onTime = mentee({ id: "onTime", hobbies: ["dancing"] });
    const late = mentee({ id: "late", ...field("ece") });
    const m3 = mentor({ id: "m3", ...field("ece") });
    const r = match({ mentors: [m1, m2, m3], mentees: [onTime, late], menteePriority: { onTime: 0, late: 1 } });
    expect(r.pairs).toHaveLength(2);
  });

  it("prefers an on-time mentee via a 2nd slot over a late mentee", () => {
    const a = mentor({ id: "a", capacity: 2 });
    const e1 = mentee({ id: "e1" });
    const e2 = mentee({ id: "e2" });
    const late = mentee({ id: "late", hobbies: ["dancing"] });
    const r = match({ mentors: [a], mentees: [late, e1, e2], menteePriority: { e1: 0, e2: 0, late: 3 } });
    expect(r.pairs.map((p) => p.menteeId).sort()).toEqual(["e1", "e2"]);
  });

  it("orders several late rounds by waiting time", () => {
    const m = mentor({ id: "m" });
    const r = match({
      mentors: [m],
      mentees: [mentee({ id: "round3" }), mentee({ id: "round1" }), mentee({ id: "round2" })],
      menteePriority: { round1: 1, round2: 2, round3: 3 },
    });
    expect(r.pairs[0].menteeId).toBe("round1");
  });

  it("gives a new mentee to the mentor who waits longer", () => {
    const waiting = mentor({ id: "waiting" });
    const fresh = mentor({ id: "fresh", hobbies: ["dancing"] });
    const r = match({ mentors: [fresh, waiting], mentees: [mentee({ hobbies: ["dancing"] })], mentorPriority: { waiting: 0, fresh: 1 } });
    expect(r.pairs[0].mentorId).toBe("waiting");
  });

  it("still avoids a cross-field match before mentor waiting time", () => {
    const waitingMath = mentor({ id: "waitingMath", ...field("mathematics") });
    const freshInf = mentor({ id: "freshInf" });
    const r = match({ mentors: [waitingMath, freshInf], mentees: [mentee()], mentorPriority: { waitingMath: 0, freshInf: 1 } });
    expect(r.pairs[0].mentorId).toBe("freshInf");
  });
});

describe("MinCostFlow", () => {
  it("solves a small assignment", () => {
    const f = new MinCostFlow(4);
    f.addEdge(0, 1, 2, 0);
    f.addEdge(1, 3, 1, 1);
    f.addEdge(1, 2, 1, 0);
    f.addEdge(2, 3, 1, 5);
    expect(f.run(0, 3)).toEqual({ flow: 2, cost: 6 });
  });
});

describe("normalize (BayernCollab formats)", () => {
  it("reads German long dates and broken encodings", () => {
    expect(normalizeDate("16. November 1999")?.getMonth()).toBe(10);
    expect(normalizeDate("30. M√§rz 2018")?.getMonth()).toBe(2);
    expect(normalizeDate("30. März 2018")?.getMonth()).toBe(2);
    expect(normalizeDate("09. Januar 2018")?.getDate()).toBe(9);
    expect(normalizeDate("December 20, 2017")?.getDate()).toBe(20);
    expect(normalizeDate("2017-12-20 21:12")?.getHours()).toBe(21);
  });
  it("removes the ConfiForms comment prefix and repairs encodings", () => {
    expect(normalizeComment("03. November 2017 10:02 Anonymous Happy to help")).toBe("Happy to help");
    expect(fixMojibake("M√º ller M√§rz")).toBe("Mü ller März");
    expect(fixMojibake("MÃ¼ller")).toBe("Müller");
  });
});

describe("mentors without a mentee", () => {
  it("reports them with a reason, like mentees without a mentor", () => {
    const m = (id: string, field: "informatics" | "ece") => ({
      role: "mentor" as const, id, email: id, firstName: id, lastName: "", gender: "female" as const, birthDate: null, nationality: "",
      field, studyProgram: "", level: "msc" as const, languages: [], hobbies: [], comments: "", registeredAt: null,
      germanSkills: true, capacity: 1, preferredCountry: "", availableFrom: null,
    });
    const e = (id: string) => ({
      role: "mentee" as const, id, email: id, firstName: id, lastName: "", gender: "male" as const, birthDate: null, nationality: "",
      field: "informatics" as const, studyProgram: "", level: "msc" as const, languages: [], hobbies: [], comments: "", registeredAt: null,
      homeCountry: "", homeUniversity: "", wantsGermanSpeaker: false, wantsSameGender: false, arrivalDate: null,
    });
    const r = match({ mentors: [m("A", "informatics"), m("B", "informatics"), m("E", "ece")], mentees: [e("x")] });
    expect(r.pairs).toHaveLength(1);
    expect(r.unmatchedMentors.map((u) => u.reason).sort()).toEqual(["allMenteesMatched", "noCompatibleMentee"]);
    expect(r.unmatchedMentorIds).toHaveLength(2);
  });
});

describe("languages from a dropdown", () => {
  it("ignores 'Other'", async () => {
    const { normalizeLanguages } = await import("./normalize");
    expect(normalizeLanguages(["Spanish", "Other", "Persian"])).toEqual(["Spanish", "Persian"]);
  });
});

describe("same-gender wish of mentors", () => {
  it("counts like the wish of a mentee", async () => {
    const { scorePair } = await import("./scoring");
    const { resolveConfig } = await import("./match");
    const mentor = {
      role: "mentor" as const, id: "m", email: "m", firstName: "M", lastName: "", gender: "female" as const, birthDate: null, nationality: "",
      field: "informatics" as const, studyProgram: "", level: "msc" as const, languages: [], hobbies: [], comments: "", registeredAt: null,
      germanSkills: true, capacity: 1, preferredCountry: "", availableFrom: null, wantsSameGender: true,
    };
    const mentee = {
      role: "mentee" as const, id: "e", email: "e", firstName: "E", lastName: "", gender: "male" as const, birthDate: null, nationality: "",
      field: "informatics" as const, studyProgram: "", level: "msc" as const, languages: [], hobbies: [], comments: "", registeredAt: null,
      homeCountry: "", homeUniversity: "", wantsGermanSpeaker: false, wantsSameGender: false, arrivalDate: null,
    };
    const soft = scorePair(mentor, mentee, resolveConfig());
    expect(soft.compatible).toBe(true);
    expect(soft.reasons.some((r) => r.code === "genderWishMissed")).toBe(true);
    expect(scorePair(mentor, mentee, resolveConfig({ sameGenderHard: true })).compatible).toBe(false);
    expect(scorePair({ ...mentor, wantsSameGender: false }, mentee, resolveConfig()).reasons.some((r) => r.code === "genderWishMissed")).toBe(false);
  });
});

describe("field from the study program", () => {
  it("knows every program of the new form", async () => {
    const { FORM_STUDY_PROGRAMS, FORM_PROGRAM_FIELD, optionId } = await import("../io/formSpec");
    for (const p of FORM_STUDY_PROGRAMS.filter((x) => x !== "Other program")) {
      expect(FORM_PROGRAM_FIELD.get(p.toLowerCase())).toBeTruthy();
      expect(FORM_PROGRAM_FIELD.get(optionId(p))).toBeTruthy();
    }
    expect(FORM_PROGRAM_FIELD.get("msc computational science and engineering")).toBe("informatics");
    expect(FORM_PROGRAM_FIELD.get("msc microelectronics and chip design")).toBe("ece");
  });
});

describe("one rule for too few mentors", () => {
  const M = [mentor({ id: "info", capacity: 2 }), mentor({ id: "math", field: "mathematics" })];
  const E = [mentee({ id: "a" }), mentee({ id: "b" })];
  const used = (s: Shortage) => new Set(match({ mentors: M, mentees: E, config: withShortage(resolveConfig(), s) }).pairs.map((p) => p.mentorId)).size;
  it("mixes first, gives a second mentee first, or never mixes", () => {
    expect(used("mixFirst")).toBe(2);
    expect(used("secondFirst")).toBe(1);
    expect(used("neverMix")).toBe(1);
    const onlyMath = (s: Shortage) => match({ mentors: [M[1]], mentees: [E[0]], config: withShortage(resolveConfig(), s) }).pairs.length;
    expect([onlyMath("mixFirst"), onlyMath("secondFirst"), onlyMath("neverMix")]).toEqual([1, 1, 0]);
  });
  it("is stored and read back; the default is to mix first", () => {
    expect(shortageOf(resolveConfig())).toBe("mixFirst");
    for (const s of ["mixFirst", "secondFirst", "neverMix"] as Shortage[]) expect(shortageOf(withShortage(resolveConfig(), s))).toBe(s);
  });
});
