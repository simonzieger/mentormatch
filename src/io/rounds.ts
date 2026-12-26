/**
 * Registration rounds: main round + any number of late rounds.
 *
 * The result Excel is the memory of the app. Its sheets "Status" and "Rounds"
 * hold who registered when, who is matched with whom since which round,
 * who withdrew, and what each person was told by email.
 * A late round = new BayernCollab export + the newest result Excel.
 */
import * as XLSX from "xlsx-js-style";
import { clean, normalizeDate } from "../engine/normalize";
import { match, pairKey } from "../engine/match";
import type { Field, MatchConfig, Mentee, Mentor, Pair } from "../engine/types";
import type { Role } from "./columns";
import { fieldName } from "./format";

export type Status = "matched" | "unmatched" | "withdrawn";
/** What the person was told last. "" = nothing yet. */
export type Informed = "" | "match" | "unmatched" | "partnerWithdrew";

export interface StatePerson {
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  field: string;
  /** 0 = main round (on time), 1 = first late round, ... */
  firstRound: number;
  status: Status;
  partners: string[];
  /** Partners of saved pairs that ended because one of the two left the program. */
  formerPartners: string[];
  informed: Informed;
  informedRound: number | null;
  withdrawnRound: number | null;
}

export interface StatePair {
  mentorEmail: string;
  menteeEmail: string;
  since: number;
}

export interface RoundInfo {
  index: number;
  date: Date;
  /** Date filter of this round (registrations from). */
  since: Date | null;
  /** Semester filter of this round (forms with a semester field). */
  semester: string | null;
  newMentees: number;
  newMentors: number;
  newPairs: number;
  withdrawals: number;
}

export interface MatchState {
  rounds: RoundInfo[];
  people: Map<string, StatePerson>;
  /** Active pairs only. Pairs with a withdrawn person are removed. */
  pairs: StatePair[];
}

export const roundLabel = (i: number) => (i === 0 ? "Main round" : `Late round ${i}`);
/** For file names: "Main-round", "Late-round-2". */
export const roundSlug = (i: number) => roundLabel(i).replace(/ /g, "-");
const parseRound = (v: unknown): number => {
  const s = clean(v);
  if (!s || /main/i.test(s)) return 0;
  return Number(s.match(/\d+/)?.[0] ?? 0);
};
export const STATUS_NAME: Record<Status, string> = { matched: "matched", unmatched: "no match", withdrawn: "withdrawn" };
const INFORMED_NAME: Record<Informed, string> = { "": "", match: "Match", unmatched: "No match", partnerWithdrew: "Partner withdrew" };
const parseName = <T extends string>(map: Record<T, string>, v: unknown, fallback: T): T => {
  const s = clean(v).toLowerCase();
  return (Object.keys(map) as T[]).find((k) => map[k].toLowerCase() === s) ?? fallback;
};

export const STATUS_SHEET = "Status";
export const ROUNDS_SHEET = "Rounds";
const STATUS_HEADERS = [
  "Email", "Role", "First name", "Last name", "Field", "Registered in", "Status",
  "Partner (email)", "Pair since", "Last informed about", "Informed in", "Withdrew in",
  "Earlier partners (email)",
];
const ROUNDS_HEADERS = ["Round", "Date", "Registrations from", "Semester", "New mentees", "New mentors", "New pairs", "Withdrawals"];
const col = (r: Record<string, unknown>, header: string): unknown => r[header];
const emails = (v: unknown) => clean(v).split(/[,;]\s*/).map((p) => p.trim().toLowerCase()).filter(Boolean);

// ---------------------------------------------------------------- read

/** Reads the memory from a result Excel. Returns null if the file is not a result Excel. */
export function readState(data: ArrayBuffer): MatchState | null {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(data, { type: "array", cellDates: true });
  } catch {
    return null;
  }
  const ws = wb.Sheets[STATUS_SHEET];
  if (!ws) return null;
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: true, defval: "" });
  if (!rows.length || col(rows[0], "Email") === undefined || col(rows[0], "Role") === undefined) return null;

  const people = new Map<string, StatePerson>();
  const pairs: StatePair[] = [];
  for (const r of rows) {
    const email = clean(col(r, "Email")).toLowerCase();
    if (!email) continue;
    const role: Role = /mentee/i.test(clean(col(r, "Role"))) ? "mentee" : "mentor";
    const partners = emails(col(r, "Partner (email)"));
    const status = parseName<Status>(STATUS_NAME, col(r, "Status"), "unmatched");
    people.set(`${role}:${email}`, {
      email, role, partners, status,
      formerPartners: emails(col(r, "Earlier partners (email)")),
      firstName: clean(col(r, "First name")), lastName: clean(col(r, "Last name")), field: clean(col(r, "Field")),
      firstRound: parseRound(col(r, "Registered in")),
      informed: parseName<Informed>(INFORMED_NAME, col(r, "Last informed about"), ""),
      informedRound: clean(col(r, "Informed in")) ? parseRound(col(r, "Informed in")) : null,
      withdrawnRound: clean(col(r, "Withdrew in")) ? parseRound(col(r, "Withdrew in")) : null,
    });
    if (role === "mentee" && status === "matched" && partners[0]) {
      pairs.push({ mentorEmail: partners[0], menteeEmail: email, since: parseRound(col(r, "Pair since")) });
    }
  }

  const rounds: RoundInfo[] = [];
  const rs = wb.Sheets[ROUNDS_SHEET];
  if (rs) {
    for (const r of XLSX.utils.sheet_to_json<Record<string, unknown>>(rs, { raw: true, defval: "" })) {
      if (!clean(col(r, "Round"))) continue;
      rounds.push({
        index: parseRound(col(r, "Round")),
        date: normalizeDate(col(r, "Date")) ?? new Date(),
        since: normalizeDate(col(r, "Registrations from")),
        semester: clean(col(r, "Semester")) || null,
        newMentees: Number(col(r, "New mentees")) || 0,
        newMentors: Number(col(r, "New mentors")) || 0,
        newPairs: Number(col(r, "New pairs")) || 0,
        withdrawals: Number(col(r, "Withdrawals")) || 0,
      });
    }
  }
  if (!rounds.length) {
    const last = Math.max(0, ...[...people.values()].map((p) => p.firstRound));
    for (let i = 0; i <= last; i++) rounds.push({ index: i, date: new Date(), since: null, semester: null, newMentees: 0, newMentors: 0, newPairs: 0, withdrawals: 0 });
  }
  rounds.sort((a, b) => a.index - b.index);
  return { rounds, people, pairs };
}

export const stateKey = (role: Role, email: string) => `${role}:${email.toLowerCase()}`;

/** "No match (Main round)" – what the person was told last, for the result Excel. */
export const lastMailText = (p: StatePerson | undefined) =>
  p?.informed ? `${INFORMED_NAME[p.informed]}${p.informedRound == null ? "" : ` (${roundLabel(p.informedRound)})`}` : "";

// ---------------------------------------------------------------- prepare a round

export interface RoundContext {
  roundIndex: number;
  /** Round of first registration per person id (email). Used as priority. */
  firstRound: Record<string, number>;
  /** Ids of withdrawn people (mentors and mentees). */
  withdrawn: Set<string>;
  /**
   * People in the memory who are no longer in the export. Nothing changes for them:
   * their pairs stay, they get no mails. Only a withdrawal marked in the app ends a pair.
   */
  missing: StatePerson[];
  /** Stand-ins built from the memory for missing people who have a pair, so the pair can stay. */
  ghostMentors: Mentor[];
  ghostMentees: Mentee[];
  /** Active pairs from earlier rounds. They stay as they are. */
  fixedPairs: StatePair[];
  /** Pairs that end in this round because one person withdrew. */
  endedPairs: StatePair[];
  newMentors: number;
  newMentees: number;
}

export function prepareRound(
  state: MatchState | null,
  mentors: Mentor[],
  mentees: Mentee[],
  withdrawnNow: Set<string>,
  reactivated: Set<string>,
): RoundContext {
  const roundIndex = state ? state.rounds[state.rounds.length - 1].index + 1 : 0;
  const firstRound: Record<string, number> = {};
  const inExport = new Set<string>();
  let newMentors = 0;
  let newMentees = 0;
  for (const p of [...mentors, ...mentees]) {
    const key = stateKey(p.role, p.email);
    inExport.add(key);
    const known = state?.people.get(key);
    firstRound[p.id] = known ? known.firstRound : roundIndex;
    if (state && !known) {
      if (p.role === "mentor") newMentors++;
      else newMentees++;
    }
  }

  const missing = state
    ? [...state.people.values()].filter((p) => p.status !== "withdrawn" && !inExport.has(stateKey(p.role, p.email)))
    : [];
  const withdrawn = new Set<string>();
  if (state) for (const p of state.people.values()) if (p.status === "withdrawn") withdrawn.add(p.email);
  for (const id of withdrawnNow) withdrawn.add(id);
  for (const id of reactivated) withdrawn.delete(id);

  const fixedPairs: StatePair[] = [];
  const endedPairs: StatePair[] = [];
  for (const sp of state?.pairs ?? []) {
    const gone = withdrawn.has(sp.mentorEmail) || withdrawn.has(sp.menteeEmail);
    (gone ? endedPairs : fixedPairs).push(sp);
  }
  // Stand-ins for missing people with a pair. A missing mentor gets no new mentees (capacity = current pairs).
  const ghostMentors: Mentor[] = [];
  const ghostMentees: Mentee[] = [];
  for (const m of missing) {
    if (m.status !== "matched" || withdrawn.has(m.email)) continue;
    firstRound[m.email] = m.firstRound;
    const g = ghost(m);
    if (g.role === "mentor") ghostMentors.push({ ...g, capacity: Math.max(1, fixedPairs.filter((p) => p.mentorEmail === m.email).length) });
    else ghostMentees.push(g);
  }
  return { roundIndex, firstRound, withdrawn, missing, fixedPairs, endedPairs, newMentors, newMentees, ghostMentors, ghostMentees };
}

/** Field text in the Status sheet -> field. */
export const FIELD_FROM_TEXT: Record<string, Field> = {
  Informatics: "informatics", Mathematics: "mathematics", ECE: "ece",
};

/** A person rebuilt from the memory (only what is needed to keep a pair and write mails). */
function ghost(p: StatePerson): Mentor | Mentee {
  const base = {
    id: p.email, email: p.email, firstName: p.firstName, lastName: p.lastName, gender: "unknown" as const,
    birthDate: null, nationality: "", field: FIELD_FROM_TEXT[p.field] ?? null,
    studyProgram: "(not in the current export)", level: "unknown" as const, languages: [], hobbies: [],
    comments: "This person is missing in the current BayernCollab export. The pair stays as it is.", registeredAt: null,
  };
  return p.role === "mentor"
    ? { ...base, role: "mentor", germanSkills: false, capacity: 1, preferredCountry: "", availableFrom: null, wantsSameGender: false }
    : { ...base, role: "mentee", homeCountry: "", homeUniversity: "", wantsGermanSpeaker: false, wantsSameGender: false, arrivalDate: null };
}

// ---------------------------------------------------------------- match a round

export interface RoundMatch {
  ctx: RoundContext;
  activeMentors: Mentor[];
  activeMentees: Mentee[];
  pairs: Pair[];
}

/** Separates withdrawn people, keeps pairs from earlier rounds, and matches the rest with priority. */
export function matchRound(
  state: MatchState | null,
  mentors: Mentor[],
  mentees: Mentee[],
  config: Partial<MatchConfig>,
  options: {
    withdrawnNow?: Set<string>;
    reactivated?: Set<string>;
    locked?: { mentorId: string; menteeId: string }[];
    forbidden?: Set<string>;
  } = {},
): RoundMatch {
  const ctx = prepareRound(state, mentors, mentees, options.withdrawnNow ?? new Set(), options.reactivated ?? new Set());
  // Someone with a pair who registers again in the other role: the pair stays, the new registration is
  // left out (after the matching, a new registration does not undo a match – people write to us instead).
  const pairedAsMentor = new Set(ctx.fixedPairs.map((p) => p.mentorEmail));
  const pairedAsMentee = new Set(ctx.fixedPairs.map((p) => p.menteeEmail));
  const activeMentors = [...mentors, ...ctx.ghostMentors].filter((m) => !ctx.withdrawn.has(m.id) && !pairedAsMentee.has(m.id));
  const activeMentees = [...mentees, ...ctx.ghostMentees].filter((m) => !ctx.withdrawn.has(m.id) && !pairedAsMentor.has(m.id));
  const fixed = ctx.fixedPairs.map((p) => ({ mentorId: p.mentorEmail, menteeId: p.menteeEmail }));
  const result = match({
    mentors: activeMentors,
    mentees: activeMentees,
    config,
    locked: [...fixed, ...(options.locked ?? [])],
    forbidden: options.forbidden,
    menteePriority: ctx.firstRound,
    mentorPriority: ctx.firstRound,
  });
  return { ctx, activeMentors, activeMentees, pairs: result.pairs };
}

/** Keys of pairs from earlier rounds (they cannot be changed in the UI). */
export const fixedKeys = (ctx: RoundContext) => new Set(ctx.fixedPairs.map((p) => pairKey(p.mentorEmail, p.menteeEmail)));

// ---------------------------------------------------------------- which mails

export interface LostPartner {
  id: string;
  role: Role;
  partnerId: string;
  /** true if the person also gets a new partner in this round (separate match mail). */
  newMatch: boolean;
}

export interface MailPlan {
  newPairs: Pair[];
  unmatchedMenteeIds: string[];
  unmatchedMentorIds: string[];
  lostPartner: LostPartner[];
}

/**
 * Mails only for changes: new pairs, people whose partner withdrew (always, also if they get a new partner),
 * and people without a match who were not told so yet.
 */
export function planMails(
  state: MatchState | null,
  ctx: RoundContext,
  pairs: Pair[],
  activeMentors: Mentor[],
  activeMentees: Mentee[],
): MailPlan {
  const fixed = new Set(ctx.fixedPairs.map((p) => pairKey(p.mentorEmail, p.menteeEmail)));
  const newPairs = pairs.filter((p) => !fixed.has(pairKey(p.mentorId, p.menteeId)));
  const withNewPartner = new Set(newPairs.flatMap((p) => [p.mentorId, p.menteeId]));
  const hasPair = new Set(pairs.flatMap((p) => [p.mentorId, p.menteeId]));

  const lost = new Map<string, LostPartner>();
  for (const ep of ctx.endedPairs) {
    const sides: [string, Role, string][] = [
      [ep.mentorEmail, "mentor", ep.menteeEmail],
      [ep.menteeEmail, "mentee", ep.mentorEmail],
    ];
    for (const [id, role, partnerId] of sides) {
      if (ctx.withdrawn.has(id) || lost.has(id)) continue;
      lost.set(id, { id, role, partnerId, newMatch: withNewPartner.has(id) });
    }
  }

  const alreadyTold = (role: Role, id: string) => {
    const informed = state?.people.get(stateKey(role, id))?.informed;
    return informed === "unmatched" || informed === "partnerWithdrew";
  };
  const unmatchedMenteeIds = activeMentees
    .filter((m) => !hasPair.has(m.id) && !lost.has(m.id) && !alreadyTold("mentee", m.id))
    .map((m) => m.id);
  const unmatchedMentorIds = activeMentors
    .filter((m) => !hasPair.has(m.id) && !lost.has(m.id) && !alreadyTold("mentor", m.id))
    .map((m) => m.id);
  return { newPairs, unmatchedMenteeIds, unmatchedMentorIds, lostPartner: [...lost.values()] };
}

// ---------------------------------------------------------------- next memory

export function nextState(
  prev: MatchState | null,
  ctx: RoundContext,
  allMentors: Mentor[],
  allMentees: Mentee[],
  pairs: Pair[],
  mails: MailPlan,
  since: Date | null,
  date = new Date(),
  semester: string | null = null,
): MatchState {
  const r = ctx.roundIndex;
  const people = new Map<string, StatePerson>();
  for (const [k, p] of prev?.people ?? []) people.set(k, { ...p, partners: [...p.partners], formerPartners: [...p.formerPartners] });

  const sincePrev = new Map((prev?.pairs ?? []).map((p) => [pairKey(p.mentorEmail, p.menteeEmail), p.since]));
  const statePairs: StatePair[] = pairs.map((p) => ({
    mentorEmail: p.mentorId,
    menteeEmail: p.menteeId,
    since: sincePrev.get(pairKey(p.mentorId, p.menteeId)) ?? r,
  }));
  const partnersOf = new Map<string, string[]>();
  for (const p of statePairs) {
    partnersOf.set(p.mentorEmail, [...(partnersOf.get(p.mentorEmail) ?? []), p.menteeEmail]);
    partnersOf.set(p.menteeEmail, [...(partnersOf.get(p.menteeEmail) ?? []), p.mentorEmail]);
  }

  const told = new Map<string, Informed>();
  for (const p of mails.newPairs) {
    told.set(p.mentorId, "match");
    told.set(p.menteeId, "match");
  }
  for (const l of mails.lostPartner) if (!l.newMatch) told.set(l.id, "partnerWithdrew");
  for (const id of [...mails.unmatchedMenteeIds, ...mails.unmatchedMentorIds]) told.set(id, "unmatched");

  let withdrawals = 0;
  for (const p of [...allMentors, ...allMentees]) {
    const key = stateKey(p.role, p.email);
    const old = people.get(key);
    const isWithdrawn = ctx.withdrawn.has(p.id);
    if (isWithdrawn && old?.status !== "withdrawn") withdrawals++;
    const partners = isWithdrawn ? [] : partnersOf.get(p.id) ?? [];
    people.set(key, {
      email: p.email,
      role: p.role,
      firstName: p.firstName,
      lastName: p.lastName,
      field: fieldName(p.field),
      firstRound: old?.firstRound ?? r,
      status: isWithdrawn ? "withdrawn" : partners.length ? "matched" : "unmatched",
      partners,
      formerPartners: old?.formerPartners ?? [],
      informed: told.get(p.id) ?? old?.informed ?? "",
      informedRound: told.has(p.id) ? r : old?.informedRound ?? null,
      withdrawnRound: isWithdrawn ? old?.withdrawnRound ?? r : null,
    });
  }
  // People who are no longer in the export and have no pair keep their old entry, except if they left the
  // program now or were taken back in.
  const seen = new Set([...allMentors, ...allMentees].map((p) => stateKey(p.role, p.email)));
  for (const [key, p] of people) {
    const isWithdrawn = ctx.withdrawn.has(p.email);
    if (seen.has(key) || isWithdrawn === (p.status === "withdrawn")) continue;
    if (isWithdrawn) withdrawals++;
    people.set(key, { ...p, partners: [], status: isWithdrawn ? "withdrawn" : "unmatched", withdrawnRound: isWithdrawn ? r : null });
  }
  // Pairs that ended now are remembered on both sides (certificates for mentors whose mentee left).
  const remember = (role: Role, id: string, partner: string) => {
    const p = people.get(stateKey(role, id));
    if (p && !p.formerPartners.includes(partner)) p.formerPartners = [...p.formerPartners, partner];
  };
  for (const e of ctx.endedPairs) {
    remember("mentor", e.mentorEmail, e.menteeEmail);
    remember("mentee", e.menteeEmail, e.mentorEmail);
  }

  const round: RoundInfo = {
    index: r,
    date,
    since,
    semester,
    newMentees: prev ? ctx.newMentees : allMentees.length,
    newMentors: prev ? ctx.newMentors : allMentors.length,
    newPairs: mails.newPairs.length,
    withdrawals,
  };
  return { rounds: [...(prev?.rounds ?? []), round], people, pairs: statePairs };
}

// ---------------------------------------------------------------- write

export function stateRows(state: MatchState): { status: unknown[][]; rounds: unknown[][]; statusHeaders: string[]; roundHeaders: string[] } {
  const since = new Map(state.pairs.map((p) => [p.menteeEmail, p.since]));
  const order: Record<Status, number> = { matched: 0, unmatched: 1, withdrawn: 2 };
  const people = [...state.people.values()].sort(
    (a, b) => a.role.localeCompare(b.role) || order[a.status] - order[b.status] || a.lastName.localeCompare(b.lastName),
  );
  const status = people.map((p) => [
    p.email,
    p.role === "mentor" ? "Mentor" : "Mentee",
    p.firstName,
    p.lastName,
    p.field,
    roundLabel(p.firstRound),
    STATUS_NAME[p.status],
    p.partners.join(", "),
    p.role === "mentee" && p.status === "matched" ? roundLabel(since.get(p.email) ?? 0) : "",
    INFORMED_NAME[p.informed],
    p.informedRound == null ? "" : roundLabel(p.informedRound),
    p.withdrawnRound == null ? "" : roundLabel(p.withdrawnRound),
    p.formerPartners.join(", "),
  ]);
  const rounds = state.rounds.map((r) => [roundLabel(r.index), r.date, r.since ?? "", r.semester ?? "", r.newMentees, r.newMentors, r.newPairs, r.withdrawals]);
  return { status, rounds, statusHeaders: STATUS_HEADERS, roundHeaders: ROUNDS_HEADERS };
}

// ---------------------------------------------------------------- changed email addresses

export interface EmailChange {
  role: Role;
  name: string;
  oldEmail: string;
  newEmail: string;
}

const nameKey = (first: string, last: string) =>
  `${first} ${last}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/**
 * A person from the memory is missing in the export, and a "new" person with the same name and role
 * is there: very likely the same person with a corrected email address.
 */
export function emailChangeCandidates(state: MatchState | null, ctx: RoundContext, mentors: Mentor[], mentees: Mentee[]): EmailChange[] {
  if (!state) return [];
  const out: EmailChange[] = [];
  for (const m of ctx.missing) {
    const pool = m.role === "mentor" ? mentors : mentees;
    const match = pool.find(
      (p) => !state.people.has(stateKey(p.role, p.email)) && nameKey(p.firstName, p.lastName) === nameKey(m.firstName, m.lastName),
    );
    if (match) out.push({ role: m.role, name: `${m.firstName} ${m.lastName}`, oldEmail: m.email, newEmail: match.email });
  }
  return out;
}

/** Replaces an email address in the memory (person, partners, pairs). */
export function renameInState(state: MatchState, change: EmailChange): MatchState {
  const { role, oldEmail, newEmail } = change;
  const swap = (e: string) => (e === oldEmail ? newEmail : e);
  const people = new Map<string, StatePerson>();
  for (const [k, p] of state.people) {
    if (k === stateKey(role, oldEmail)) people.set(stateKey(role, newEmail), { ...p, email: newEmail });
    else people.set(k, { ...p, partners: p.partners.map(swap), formerPartners: p.formerPartners.map(swap) });
  }
  const pairs = state.pairs.map((p) =>
    role === "mentor" ? { ...p, mentorEmail: swap(p.mentorEmail) } : { ...p, menteeEmail: swap(p.menteeEmail) },
  );
  return { ...state, people, pairs };
}
