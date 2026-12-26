/**
 * Broadcast mail ("Rundmail"): one personalized mail to many participants,
 * e.g. an invitation to a get-together. The recipients come from the memory
 * (sheet "Status"), so only the newest result Excel is needed.
 */
import type { Field } from "../engine/types";
import type { Role } from "./columns";
import { render, type Draft, type MailSettings } from "./email";
import { FIELD_FROM_TEXT, type MatchState, type Status } from "./rounds";

export interface Recipient {
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  field: Field | null;
  status: Status;
  /** Names of the current partners ("Anna Huber, Wei Li"). */
  partnerNames: string;
  partnerCount: number;
  /** Partners of earlier pairs that ended because somebody left. */
  formerNames: string;
  formerCount: number;
  firstRound: number;
}


export function recipientsFromState(state: MatchState): Recipient[] {
  const byEmail = new Map([...state.people.values()].map((p) => [`${p.role}:${p.email}`, p]));
  return [...state.people.values()]
    .map((p) => {
      const partnerRole = p.role === "mentor" ? "mentee" : "mentor";
      const nameOf = (e: string) => {
        const x = byEmail.get(`${partnerRole}:${e}`);
        return x ? `${x.firstName} ${x.lastName}`.trim() : e;
      };
      const names = p.partners.map(nameOf);
      const former = p.formerPartners.filter((e) => !p.partners.includes(e)).map(nameOf);
      return {
        email: p.email,
        role: p.role,
        firstName: p.firstName,
        lastName: p.lastName,
        field: FIELD_FROM_TEXT[p.field] ?? null,
        status: p.status,
        partnerNames: names.join(", "),
        partnerCount: names.length,
        formerNames: former.join(", "),
        formerCount: former.length,
        firstRound: p.firstRound,
      };
    })
    .sort((a, b) => a.role.localeCompare(b.role) || a.lastName.localeCompare(b.lastName));
}

export interface BroadcastFilter {
  roles: Record<Role, boolean>;
  statuses: Record<Status, boolean>;
  fields: Record<Field, boolean>;
}

export const DEFAULT_FILTER: BroadcastFilter = {
  roles: { mentor: true, mentee: true },
  statuses: { matched: true, unmatched: true, withdrawn: false },
  fields: { informatics: true, mathematics: true, ece: true },
};

export function filterRecipients(list: Recipient[], f: BroadcastFilter): Recipient[] {
  return list.filter((r) => f.roles[r.role] && f.statuses[r.status] && (r.field ? f.fields[r.field] : true));
}


export function recipientValues(r: Recipient, s: MailSettings): Record<string, string> {
  const program = s.programs[r.field ?? "informatics"];
  return {
    firstName: r.firstName,
    lastName: r.lastName,
    role: r.role,
    matched: r.partnerCount > 0 ? "yes" : "",
    partnerRole: r.role === "mentee" ? "mentor" : r.partnerCount > 1 ? "mentees" : "mentee",
    partnerNames: r.partnerNames,
    program: program.name,
    programEmail: program.email,
    semester: s.semester,
    signature: s.signature,
  };
}

/** One personal draft per recipient. No CC: the program mailbox does not need 200 copies. */
export function broadcastDrafts(s: MailSettings, recipients: Recipient[]): Draft[] {
  const t = s.templates.broadcast;
  return recipients.map((r) => {
    const v = recipientValues(r, s);
    return {
      id: `broadcast:${r.role}:${r.email}`,
      kind: "broadcast",
      to: [r.email],
      cc: [],
      from: s.setFrom ? s.programs[r.field ?? "informatics"].email : "",
      subject: render(t.subject, v),
      body: render(t.body, v),
      title: `${r.firstName} ${r.lastName} (${r.role === "mentor" ? "Mentor" : "Mentee"})`,
    };
  });
}

/** Recipient list for a Word mail merge ("Seriendruck"). Column names = Word merge fields. */
export function mergeRows(s: MailSettings, recipients: Recipient[]): { headers: string[]; rows: string[][] } {
  // No full mail text here: Word cuts long Excel cells in a mail merge. The text is written in Word.
  const headers = ["Email", "FirstName", "LastName", "Role", "Program", "ProgramEmail", "Partners", "Status"];
  const rows = recipients.map((r) => {
    const v = recipientValues(r, s);
    return [
      r.email, r.firstName, r.lastName, r.role === "mentor" ? "Mentor" : "Mentee", v.program, v.programEmail, r.partnerNames,
      r.status === "matched" ? "matched" : r.status === "unmatched" ? "no match" : "withdrawn",
    ];
  });
  return { headers, rows };
}

/** Addresses in groups (BCC), so that no mail has too many recipients. */
export function bccChunks(recipients: Recipient[], size = 50, sep = ";"): string[] {
  const out: string[] = [];
  for (let i = 0; i < recipients.length; i += size) out.push(recipients.slice(i, i + size).map((r) => r.email).join(`${sep} `));
  return out;
}
