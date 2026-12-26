/**
 * Email drafts: simple templates, mailto: links and .eml files.
 *
 * Two ways to send:
 *  - mailto: opens one draft in the default mail program (Outlook, new Outlook, Apple Mail, ...)
 *  - .eml with "X-Unsent: 1": classic Outlook opens the file as an editable,
 *    unsent message. All drafts come in one ZIP file.
 * In both cases a human reads the mail and clicks "Send".
 */
import { zipSync, strToU8 } from "fflate";
import { FIELD_PROGRAM } from "../engine/normalize";
import type { Field, Mentee, Mentor, Pair } from "../engine/types";
import { shared } from "./format";

export type TemplateKind = "match" | "menteeUnmatched" | "mentorUnmatched" | "partnerWithdrew" | "broadcast" | "certificate";

export interface Template {
  subject: string;
  body: string;
}

export interface ProgramSettings {
  name: string;
  email: string;
}

export interface MailSettings {
  semester: string;
  signature: string;
  programs: Record<Field, ProgramSettings>;
  /** Put the program address in CC. */
  ccProgram: boolean;
  /** Set "From" in .eml files (only works if you may send as this address). */
  setFrom: boolean;
  templates: Record<TemplateKind, Template>;
}

/**
 * The semester a round belongs to, from the date of its main round.
 * Registrations for the winter semester close in summer, late rounds run until October;
 * registrations for the summer semester close in winter.
 */
export function suggestSemester(mainRound: Date): string {
  const y = mainRound.getFullYear();
  const m = mainRound.getMonth() + 1;
  if (m >= 4 && m <= 10) return `winter semester ${y}/${String((y + 1) % 100).padStart(2, "0")}`;
  return `summer semester ${m >= 11 ? y + 1 : y}`;
}

/**
 * The semester from the mentees' arrival dates (the middle one): arrival from July -> winter semester,
 * up to June -> summer semester. Better than the date of the round; null without arrival dates.
 */
export function semesterFromArrivals(dates: (Date | null)[]): string | null {
  const known = dates.filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime());
  if (!known.length) return null;
  const mid = known[Math.floor(known.length / 2)];
  const y = mid.getFullYear();
  return mid.getMonth() + 1 >= 7 ? `winter semester ${y}/${String((y + 1) % 100).padStart(2, "0")}` : `summer semester ${y}`;
}

/** true if the semester text names another semester than the suggestion (case and spaces do not count). */
export const semesterDiffers = (text: string, suggestion: string) =>
  text.toLowerCase().replace(/\s+/g, " ").trim() !== suggestion.toLowerCase();

export const DEFAULT_MAIL_SETTINGS: MailSettings = {
  semester: "winter semester 2026/27",
  signature: "Your CIT Mentoring Team",
  programs: {
    informatics: { name: FIELD_PROGRAM.informatics, email: "minga-mentoring.asa@xcit.tum.de" },
    mathematics: { name: FIELD_PROGRAM.mathematics, email: "minga-mentoring.asa@xcit.tum.de" },
    ece: { name: FIELD_PROGRAM.ece, email: "mix-ece.asa@xcit.tum.de" },
  },
  ccProgram: true,
  setFrom: false,
  templates: {
    match: {
      subject: "Your {{program}} match: {{mentorFirstName}} & {{menteeFirstName}}",
      body: `Dear {{mentorFirstName}}, dear {{menteeFirstName}},

we are happy to introduce you to each other as mentor and mentee in the {{program}} for the {{semester}}!

Mentor: {{mentorFirstName}} {{mentorLastName}} ({{mentorEmail}}){{#mentorStudyProgram}}, {{mentorStudyProgram}}{{/mentorStudyProgram}}
Mentee: {{menteeFirstName}} {{menteeLastName}} ({{menteeEmail}}){{#menteeStudyProgram}}, {{menteeStudyProgram}}{{/menteeStudyProgram}}{{#menteeHomeUniversity}}, coming from {{menteeHomeUniversity}}{{/menteeHomeUniversity}}
{{#arrivalDate}}Planned arrival in Munich: {{arrivalDate}}
{{/arrivalDate}}{{#sharedHobbies}}
You both like: {{sharedHobbies}}{{/sharedHobbies}}{{#sharedLanguages}}
You can also talk in: {{sharedLanguages}}{{/sharedLanguages}}

{{mentorFirstName}}, please write to {{menteeFirstName}} by email in the next days and introduce yourself.
{{menteeFirstName}}, please answer and tell your mentor when you will arrive.
Plan to meet in person soon after the arrival, if your schedules allow it.

We will send you information about our monthly get-togethers by email.
If you do not get an answer from your match, please contact us at {{programEmail}}.

Have a great semester!
{{signature}}`,
    },
    menteeUnmatched: {
      subject: "{{program}}: your registration",
      body: `Dear {{firstName}},

thank you for your registration for the {{program}} in the {{semester}}.

Unfortunately, we could not find a fitting mentor for you for now.
If a fitting mentor registers later, we will contact you again – you do not need to do anything.
You are still very welcome at our monthly get-togethers – we will send you the dates by email.

If you have questions, please contact us at {{programEmail}}.

Best regards,
{{signature}}`,
    },
    mentorUnmatched: {
      subject: "{{program}}: your registration as a mentor",
      body: `Dear {{firstName}},

thank you very much for your registration as a mentor for the {{program}} in the {{semester}}.

Unfortunately, we could not give you a fitting mentee for now. We are sorry!
If a fitting mentee registers later, we will contact you again – you do not need to do anything.
You are still very welcome at our monthly get-togethers.

Best regards,
{{signature}}`,
    },
    broadcast: {
      subject: "{{program}}: get-together on [DATE]",
      body: `Dear {{firstName}},

we would like to invite you to our next get-together of the {{program}}!

When: [DATE], [TIME]
Where: [PLACE]

{{#matched}}It is a great chance to meet your {{partnerRole}} {{partnerNames}} in person.{{/matched}}{{^matched}}Everybody is welcome – it is a great chance to meet other international and local students.{{/matched}}

Please answer this email by [DATE] if you will come.

Best regards,
{{signature}}`,
    },
    certificate: {
      subject: "{{program}}: thank you and your certificate",
      body: `Dear {{firstName}},

thank you for being a mentor in the {{program}} in the {{semester}}! Mentors like you make it much easier for international students to settle in at TUM and in Munich.

Your certificate is attached to this mail.

Best regards,
{{signature}}`,
    },
    partnerWithdrew: {
      subject: "{{program}}: news about your match",
      body: `Dear {{firstName}},

unfortunately, your {{partnerRole}} {{partnerFirstName}} {{partnerLastName}} can no longer take part in the {{program}}.

We are sorry about this.
{{#newMatch}}Good news: we have already found a new match for you. You will get a separate email with the details.{{/newMatch}}{{^newMatch}}If a new match becomes possible, we will contact you again – you do not need to do anything.{{/newMatch}}
If you have questions, please contact us at {{programEmail}}.

Best regards,
{{signature}}`,
    },
  },
};

/**
 * Earlier default texts. A saved template that still equals one of them was never changed by the user,
 * so the newest default replaces it.
 */
const EARLIER_DEFAULT_BODIES: Partial<Record<TemplateKind, string[]>> = {
  // A study program may be empty now (mentees are not asked; "Other program" counts as none), so the comma
  // before it is optional. Earlier defaults: both programs always, then only the mentee's optional.
  match: [
    DEFAULT_MAIL_SETTINGS.templates.match.body.replace("Mentor: {{mentorFirstName}} {{mentorLastName}} ({{mentorEmail}}){{#mentorStudyProgram}}, {{mentorStudyProgram}}{{/mentorStudyProgram}}", "Mentor: {{mentorFirstName}} {{mentorLastName}} ({{mentorEmail}}), {{mentorStudyProgram}}").replace("Mentee: {{menteeFirstName}} {{menteeLastName}} ({{menteeEmail}}){{#menteeStudyProgram}}, {{menteeStudyProgram}}{{/menteeStudyProgram}}{{#menteeHomeUniversity}}", "Mentee: {{menteeFirstName}} {{menteeLastName}} ({{menteeEmail}}), {{menteeStudyProgram}}{{#menteeHomeUniversity}}"),
    DEFAULT_MAIL_SETTINGS.templates.match.body.replace("Mentor: {{mentorFirstName}} {{mentorLastName}} ({{mentorEmail}}){{#mentorStudyProgram}}, {{mentorStudyProgram}}{{/mentorStudyProgram}}", "Mentor: {{mentorFirstName}} {{mentorLastName}} ({{mentorEmail}}), {{mentorStudyProgram}}"),
  ],
  menteeUnmatched: [`Dear {{firstName}},

thank you for your registration for the {{program}} in the {{semester}}.

Unfortunately, we could not find a mentor for you for now, because there were more mentees than mentors.
If more mentors register later, we will contact you again – you do not need to do anything.
You are still very welcome at our monthly get-togethers – we will send you the dates by email.

If you have questions, please contact us at {{programEmail}}.

Best regards,
{{signature}}`],
  mentorUnmatched: [`Dear {{firstName}},

thank you very much for your registration as a mentor for the {{program}} in the {{semester}}.

For now we have more mentors than mentees, so we could not give you a mentee. We are sorry!
If more mentees register later, we will contact you again – you do not need to do anything.
You are still very welcome at our monthly get-togethers.

Best regards,
{{signature}}`],
};

/**
 * Only the templates the user really changed. Unchanged defaults (also earlier ones) are left out,
 * so a better default text reaches every browser.
 */
export function customTemplates(t: Partial<Record<TemplateKind, Template>> | undefined): Partial<Record<TemplateKind, Template>> {
  const out: Partial<Record<TemplateKind, Template>> = {};
  for (const k of Object.keys(t ?? {}) as TemplateKind[]) {
    const v = t![k];
    const d = DEFAULT_MAIL_SETTINGS.templates[k];
    if (!v || !d) continue;
    const unchanged = v.subject === d.subject && (v.body === d.body || (EARLIER_DEFAULT_BODIES[k] ?? []).includes(v.body));
    if (!unchanged) out[k] = v;
  }
  return out;
}

export interface Draft {
  id: string;
  kind: TemplateKind;
  to: string[];
  cc: string[];
  from: string;
  subject: string;
  body: string;
  /** Text for the list in the UI. */
  title: string;
  /** Files to attach (only the Outlook package and .eml can carry them). */
  attachments?: { name: string; data: Uint8Array }[];
}

/**
 * Replaces {{name}} with values. {{#name}}...{{/name}} is shown only if the value is not empty.
 */
export function render(template: string, values: Record<string, string>): string {
  const withSections = template.replace(/\{\{([#^])(\w+)\}\}([\s\S]*?)\{\{\/\2\}\}/g, (_, mode, key, inner) =>
    (mode === "#") === !!values[key] ? inner : "",
  );
  return withSections.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? "");
}

export const PLACEHOLDERS: Record<TemplateKind, string[]> = {
  match: [
    "mentorFirstName", "mentorLastName", "mentorEmail", "mentorStudyProgram",
    "menteeFirstName", "menteeLastName", "menteeEmail", "menteeStudyProgram", "menteeHomeUniversity", "menteeNationality",
    "arrivalDate", "sharedHobbies", "sharedLanguages", "program", "programEmail", "semester", "signature",
  ],
  menteeUnmatched: ["firstName", "lastName", "program", "programEmail", "semester", "signature"],
  mentorUnmatched: ["firstName", "lastName", "program", "programEmail", "semester", "signature"],
  broadcast: ["firstName", "lastName", "role", "matched", "partnerRole", "partnerNames", "program", "programEmail", "semester", "signature"],
  partnerWithdrew: ["firstName", "lastName", "newMatch", "partnerRole", "partnerFirstName", "partnerLastName", "program", "programEmail", "semester", "signature"],
  certificate: ["firstName", "lastName", "program", "programEmail", "semester", "signature"],
};

/** Fields that nobody fills in (a typing error), and optional parts without an end. For a warning in the editor. */
export function templateProblems(text: string, known: string[]): string[] {
  const out: string[] = [];
  const open: string[] = [];
  for (const [token, mode, key] of text.matchAll(/\{\{([#^/]?)\s*([^{}]*?)\s*\}\}/g)) {
    if (!known.includes(key) || token !== `{{${mode}${key}}}`) out.push(`${token} is not a field`);
    else if (mode === "#" || mode === "^") open.push(key);
    else if (mode === "/") {
      if (open.includes(key)) open.splice(open.lastIndexOf(key), 1);
      else out.push(`${token} has no beginning`);
    }
  }
  const rest = text.replace(/\{\{[#^/]?[^{}]*\}\}/g, "");
  if (/\{\{|\}\}/.test(rest)) out.push("a field has only one pair of brackets");
  return [...new Set([...out, ...open.map((k) => `the part {{#${k}}} has no end {{/${k}}}`)])];
}

export function buildDrafts(
  s: MailSettings,
  mentors: Mentor[],
  mentees: Mentee[],
  pairs: Pair[],
  unmatchedMenteeIds: string[],
  unmatchedMentorIds: string[],
  lostPartner: { id: string; role: "mentor" | "mentee"; partnerId: string; newMatch?: boolean }[] = [],
): Draft[] {
  const mentorById = new Map(mentors.map((m) => [m.id, m]));
  const menteeById = new Map(mentees.map((m) => [m.id, m]));
  const program = (f: Field | null) => s.programs[f ?? "informatics"];
  const common = (f: Field | null) => ({
    program: program(f).name,
    programEmail: program(f).email,
    semester: s.semester,
    signature: s.signature,
  });
  const envelope = (f: Field | null) => ({
    cc: s.ccProgram && program(f).email ? [program(f).email] : [],
    from: s.setFrom ? program(f).email : "",
  });

  const drafts: Draft[] = [];
  for (const p of pairs) {
    const mr = mentorById.get(p.mentorId);
    const me = menteeById.get(p.menteeId);
    if (!mr || !me) continue;
    const v = {
      ...common(me.field),
      mentorFirstName: mr.firstName, mentorLastName: mr.lastName, mentorEmail: mr.email, mentorStudyProgram: mr.studyProgram,
      menteeFirstName: me.firstName, menteeLastName: me.lastName, menteeEmail: me.email, menteeStudyProgram: me.studyProgram,
      menteeHomeUniversity: me.homeUniversity, menteeNationality: me.nationality,
      arrivalDate: me.arrivalDate ? me.arrivalDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "",
      sharedHobbies: shared(p, "hobby"), sharedLanguages: shared(p, "language"),
    };
    drafts.push({
      id: `match:${p.mentorId}|${p.menteeId}`, kind: "match",
      to: [mr.email, me.email], ...envelope(me.field),
      subject: render(s.templates.match.subject, v), body: render(s.templates.match.body, v),
      title: `${mr.firstName} ${mr.lastName} ↔ ${me.firstName} ${me.lastName}`,
    });
  }
  for (const id of unmatchedMenteeIds) {
    const m = menteeById.get(id);
    if (!m) continue;
    const v = { ...common(m.field), firstName: m.firstName, lastName: m.lastName };
    const t = s.templates.menteeUnmatched;
    drafts.push({
      id: `mentee:${id}`, kind: "menteeUnmatched", to: [m.email], ...envelope(m.field),
      subject: render(t.subject, v), body: render(t.body, v), title: `${m.firstName} ${m.lastName} (mentee, no match)`,
    });
  }
  for (const id of unmatchedMentorIds) {
    const m = mentorById.get(id);
    if (!m) continue;
    const v = { ...common(m.field), firstName: m.firstName, lastName: m.lastName };
    const t = s.templates.mentorUnmatched;
    drafts.push({
      id: `mentor:${id}`, kind: "mentorUnmatched", to: [m.email], ...envelope(m.field),
      subject: render(t.subject, v), body: render(t.body, v), title: `${m.firstName} ${m.lastName} (mentor, no match)`,
    });
  }
  for (const l of lostPartner) {
    const p = l.role === "mentor" ? mentorById.get(l.id) : menteeById.get(l.id);
    const partner = l.role === "mentor" ? menteeById.get(l.partnerId) : mentorById.get(l.partnerId);
    if (!p) continue;
    const v = {
      ...common(p.field), firstName: p.firstName, lastName: p.lastName,
      partnerRole: l.role === "mentor" ? "mentee" : "mentor",
      partnerFirstName: partner?.firstName ?? "", partnerLastName: partner?.lastName ?? "",
      newMatch: l.newMatch ? "yes" : "",
    };
    const t = s.templates.partnerWithdrew;
    drafts.push({
      id: `lost:${l.role}:${l.id}`, kind: "partnerWithdrew", to: [p.email], ...envelope(p.field),
      subject: render(t.subject, v), body: render(t.body, v),
      title: `${p.firstName} ${p.lastName} (${l.role === "mentor" ? "mentor" : "mentee"}: partner withdrew)`,
    });
  }
  return drafts;
}

// ---------------------------------------------------------------- mailto

/** Classic Outlook on Windows wants ";" between addresses, most other programs ",". */
export const defaultSeparator = (): string =>
  typeof navigator !== "undefined" && /Win/i.test(navigator.userAgent) ? ";" : ",";

export function mailtoUrl(d: Draft, sep = defaultSeparator()): string {
  const q = [`subject=${encodeURIComponent(d.subject)}`, `body=${encodeURIComponent(d.body.replace(/\r?\n/g, "\r\n"))}`];
  if (d.cc.length) q.unshift(`cc=${d.cc.map(encodeURIComponent).join(sep)}`);
  return `mailto:${d.to.map(encodeURIComponent).join(sep)}?${q.join("&")}`;
}

/** Some Windows mail programs cut mailto links after about 2000 characters. */
export const MAILTO_SAFE_LENGTH = 2000;

// ---------------------------------------------------------------- .eml

const b64 = (s: string) => {
  const bytes = strToU8(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
};
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

const bytesB64 = (bytes: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const lines76 = (s: string) => (s.match(/.{1,76}/g) ?? []).join("\r\n");

export function toEml(d: Draft): string {
  const head = [
    ...(d.from ? [`From: ${d.from}`] : []),
    `To: ${d.to.join(", ")}`,
    ...(d.cc.length ? [`Cc: ${d.cc.join(", ")}`] : []),
    `Subject: ${encodeHeader(d.subject)}`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
  ];
  const text = ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", lines76(b64(d.body.replace(/\r?\n/g, "\r\n")))];
  if (!d.attachments?.length) return [...head, ...text, ""].join("\r\n");
  // With attachments: multipart/mixed – the text, then each file.
  const boundary = `----MentorMatch${Math.random().toString(36).slice(2)}`;
  const parts = [
    [`--${boundary}`, ...text],
    ...d.attachments.map((a) => [
      `--${boundary}`,
      `Content-Type: ${a.name.endsWith(".pdf") ? "application/pdf" : "application/octet-stream"}; name="${encodeHeader(a.name)}"`,
      `Content-Disposition: attachment; filename="${encodeHeader(a.name)}"`,
      "Content-Transfer-Encoding: base64",
      "",
      lines76(bytesB64(a.data)),
    ]),
  ];
  return [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", ...parts.flat(), `--${boundary}--`, ""].join("\r\n");
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80);

export function emlZip(drafts: Draft[]): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const folder: Record<TemplateKind, string> = {
    match: "1 Matches",
    menteeUnmatched: "2 Mentees without match",
    mentorUnmatched: "3 Mentors without match",
    partnerWithdrew: "4 Partner withdrew",
    broadcast: "Broadcast",
    certificate: "Certificates",
  };
  drafts.forEach((d, i) => {
    const name = `${folder[d.kind]}/${String(i + 1).padStart(3, "0")} ${safeName(d.title.replace("↔", "-"))}.eml`;
    files[name] = strToU8(toEml(d));
  });
  return zipSync(files, { level: 6 });
}

/**
 * Test mode: every mail goes to one address (yours) instead of the participants.
 * The real recipients are named at the top of the text and in the subject, so each test mail can be checked.
 */
export function toTestAddress(drafts: Draft[], testTo: string): Draft[] {
  const to = testTo.trim();
  if (!to) return drafts;
  return drafts.map((d) => {
    const real = [...d.to, ...d.cc.map((c) => `CC ${c}`)].join(", ");
    return {
      ...d,
      to: [to],
      cc: [],
      from: "",
      subject: `[TEST] ${d.subject}`,
      body: `TEST – this mail would go to: ${real}\n\n${d.body}`,
    };
  });
}

/** A plain check for a typed address. */
export const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
