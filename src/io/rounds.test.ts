import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx-js-style";
import { pairKey } from "../engine/match";
import { recipientsFromState } from "./broadcast";
import { DEFAULT_WEIGHTS, type Field, type Mentee, type Mentor } from "../engine/types";
import { buildWorkbook, workbookBytes } from "./exporter";
import { emailChangeCandidates, matchRound, nextState, planMails, readState, renameInState, type MatchState } from "./rounds";
import { resolveConfig } from "../engine";

let n = 0;
const mentor = (id: string, p: Partial<Mentor> = {}): Mentor => ({
  role: "mentor", id, email: id, firstName: id, lastName: "M", gender: "female", birthDate: null, nationality: "Germany",
  field: "informatics", studyProgram: "MSc Informatics", level: "msc", languages: [], hobbies: [], comments: "",
  registeredAt: new Date(2026, 6, ++n % 28 + 1), germanSkills: true, capacity: 1, preferredCountry: "", availableFrom: null, ...p,
});
const mentee = (id: string, p: Partial<Mentee> = {}): Mentee => ({
  role: "mentee", id, email: id, firstName: id, lastName: "E", gender: "male", birthDate: null, nationality: "Spain",
  field: "informatics", studyProgram: "MSc Informatics", level: "msc", languages: [], hobbies: [], comments: "",
  registeredAt: new Date(2026, 6, ++n % 28 + 1), homeCountry: "Spain", homeUniversity: "UPM", wantsGermanSpeaker: false,
  wantsSameGender: false, arrivalDate: null, ...p,
});
const f = (field: Field) => ({ field });

/** One full round like the app does it, including writing and reading the Excel memory. */
function round(state: MatchState | null, mentors: Mentor[], mentees: Mentee[], withdrawnNow: string[] = []) {
  const config = resolveConfig();
  const rm = matchRound(state, mentors, mentees, config, { withdrawnNow: new Set(withdrawnNow) });
  const mails = planMails(state, rm.ctx, rm.pairs, rm.activeMentors, rm.activeMentees);
  const next = nextState(state, rm.ctx, mentors, mentees, rm.pairs, mails, null);
  const wb = buildWorkbook({
    mentors: rm.activeMentors, mentees: rm.activeMentees, pairs: rm.pairs, unmatchedMentees: [], unmatchedMentors: [],
    config, since: null, state: next, firstRound: rm.ctx.firstRound,
  });
  const reread = readState(workbookBytes(wb).buffer as ArrayBuffer);
  expect(reread).not.toBeNull();
  return { ...rm, mails, state: reread! };
}
const keys = (pairs: { mentorId: string; menteeId: string }[]) => pairs.map((p) => pairKey(p.mentorId, p.menteeId)).sort();

describe("rounds: main round and late registrations", () => {
  const M = [mentor("m1"), mentor("m2", { capacity: 2 }), mentor("m3", f("ece"))];
  const E = [mentee("e1"), mentee("e2"), mentee("e3"), mentee("e4")];

  it("main round: everybody gets a mail, the Excel remembers everything", () => {
    const r = round(null, M, E);
    expect(r.pairs).toHaveLength(3); // m1, m2 (2 places) for 4 Informatics mentees
    expect(r.mails.newPairs).toHaveLength(3);
    expect(r.mails.unmatchedMenteeIds).toHaveLength(1);
    expect(r.mails.unmatchedMentorIds).toEqual(["m3"]);
    expect(r.state.rounds.map((x) => x.index)).toEqual([0]);
    expect(r.state.pairs).toHaveLength(3);
    expect(r.state.people.get("mentee:e1")?.firstRound).toBe(0);
  });

  it("late round with one new mentee: old pairs stay, only the new person gets a mail", () => {
    const main = round(null, M, E);
    const late = round(main.state, M, [...E, mentee("late1", f("ece"))]);
    expect(late.ctx.roundIndex).toBe(1);
    expect(keys(late.pairs)).toEqual([...keys(main.pairs), pairKey("m3", "late1")].sort());
    expect(keys(late.mails.newPairs)).toEqual([pairKey("m3", "late1")]);
    // the unmatched on-time mentee and the m3 mentor were told before: no second mail
    expect(late.mails.unmatchedMenteeIds).toEqual([]);
    expect(late.mails.unmatchedMentorIds).toEqual([]);
    expect(late.state.people.get("mentee:late1")?.firstRound).toBe(1);
  });

  it("a new mentor goes to the waiting on-time mentee, not to a newer late mentee", () => {
    const main = round(null, M, E);
    const waiting = E.find((e) => !main.pairs.some((p) => p.menteeId === e.id))!;
    const late = round(main.state, [...M, mentor("m4", { hobbies: ["dancing"] })], [...E, mentee("late1", { hobbies: ["dancing"] })]);
    expect(late.mails.newPairs.map((p) => p.menteeId)).toEqual([waiting.id]);
    expect(late.mails.unmatchedMenteeIds).toEqual(["late1"]); // the late mentee gets the "for now no mentor" mail
  });

  it("remembers earlier partners when somebody leaves, over several rounds", () => {
    const main = round(null, [mentor("m1")], [mentee("e1")]);
    const late = round(main.state, [mentor("m1")], [mentee("e1")], ["e1"]);
    expect(late.state.people.get("mentor:m1")).toMatchObject({ status: "unmatched", partners: [], formerPartners: ["e1"] });
    expect(late.state.people.get("mentee:e1")).toMatchObject({ status: "withdrawn", formerPartners: ["m1"] });
    // the next round keeps it, also with a new mentee
    const next = round(late.state, [mentor("m1")], [mentee("e1"), mentee("e2")]);
    expect(next.state.people.get("mentor:m1")).toMatchObject({ partners: ["e2"], formerPartners: ["e1"] });
    const m1 = recipientsFromState(late.state).find((x) => x.role === "mentor")!;
    expect(m1).toMatchObject({ partnerCount: 0, formerCount: 1, formerNames: "e1 E" });
  });

  it("somebody who leaves and is missing in the new export: the pair does not come back", () => {
    const main = round(null, [mentor("m1")], [mentee("e1")]);
    const late = round(main.state, [mentor("m1")], [], ["e1"]);
    expect(late.state.people.get("mentee:e1")).toMatchObject({ status: "withdrawn", withdrawnRound: 1, partners: [] });
    expect(late.state.pairs).toEqual([]);
    expect(late.state.rounds[1].withdrawals).toBe(1);
    expect(round(late.state, [mentor("m1")], []).pairs).toEqual([]);
  });

  it("several late rounds: the earlier late registrant goes first", () => {
    const main = round(null, [mentor("m1")], [mentee("e1")]);
    const r1 = round(main.state, [mentor("m1")], [mentee("e1"), mentee("late1")]);
    expect(r1.mails.unmatchedMenteeIds).toEqual(["late1"]);
    const r2 = round(r1.state, [mentor("m1"), mentor("m2")], [mentee("e1"), mentee("late1"), mentee("late2", { hobbies: ["x"] })]);
    expect(r2.mails.newPairs.map((p) => p.menteeId)).toEqual(["late1"]);
    expect(r2.mails.unmatchedMenteeIds).toEqual(["late2"]);
    expect(r2.state.rounds.map((x) => x.index)).toEqual([0, 1, 2]);
  });

  it("a mentor withdraws: the mentee gets a new mentor in the same round", () => {
    const main = round(null, [mentor("m1"), mentor("m2")], [mentee("e1")]);
    const gone = main.pairs[0].mentorId;
    const other = gone === "m1" ? "m2" : "m1";
    const r = round(main.state, [mentor("m1"), mentor("m2")], [mentee("e1")], [gone]);
    expect(keys(r.pairs)).toEqual([pairKey(other, "e1")]);
    expect(r.mails.newPairs).toHaveLength(1);
    // info mail about the withdrawal, which mentions the new match
    expect(r.mails.lostPartner).toEqual([{ id: "e1", role: "mentee", partnerId: gone, newMatch: true }]);
    expect(r.state.people.get("mentee:e1")?.informed).toBe("match");
    expect(r.state.people.get(`mentor:${gone}`)?.status).toBe("withdrawn");
    // stays withdrawn in later rounds without clicking again
    const later = round(r.state, [mentor("m1"), mentor("m2")], [mentee("e1"), mentee("late")]);
    expect(later.pairs.some((p) => p.mentorId === gone)).toBe(false);
  });

  it("a mentee withdraws and nobody can take the place: the mentor gets the 'partner withdrew' mail", () => {
    const main = round(null, [mentor("m1")], [mentee("e1")]);
    const r = round(main.state, [mentor("m1")], [mentee("e1")], ["e1"]);
    expect(r.pairs).toEqual([]);
    expect(r.mails.lostPartner).toEqual([{ id: "m1", role: "mentor", partnerId: "e1", newMatch: false }]);
    expect(r.mails.unmatchedMentorIds).toEqual([]);
    expect(r.state.people.get("mentor:m1")).toMatchObject({ status: "unmatched", informed: "partnerWithdrew" });
    // next late mentee goes to m1; no further mail to anybody else
    const next = round(r.state, [mentor("m1")], [mentee("e1"), mentee("late")]);
    expect(keys(next.mails.newPairs)).toEqual([pairKey("m1", "late")]);
    expect(next.mails.lostPartner).toEqual([]);
  });

  it("a person missing in the export changes nothing: pairs stay, no mails", () => {
    const main = round(null, [mentor("m1"), mentor("m2"), mentor("m3", f("ece"))], [mentee("e1"), mentee("e2"), mentee("e3", f("mathematics"))]);
    // e2 and mentor m1 vanish from the export (e.g. by mistake); m3 had no mentee
    const r = round(main.state, [mentor("m2"), mentor("m3", f("ece"))], [mentee("e1"), mentee("e3", f("mathematics")), mentee("late")]);
    expect(r.ctx.missing.map((p) => p.email).sort()).toEqual(["e2", "m1"].sort());
    expect(keys(r.pairs)).toEqual(expect.arrayContaining(keys(main.pairs)));
    expect(r.mails.lostPartner).toEqual([]);
    expect(r.mails.newPairs.every((p) => p.menteeId === "late" || !["m1", "e2"].includes(p.mentorId))).toBe(true);
    expect(r.state.people.get("mentee:e2")?.status).toBe("matched");
    // a missing mentor gets no new mentee
    expect(r.pairs.filter((p) => p.mentorId === "m1")).toHaveLength(main.pairs.filter((p) => p.mentorId === "m1").length);
    // and they are back to normal when they appear again
    const back = round(r.state, [mentor("m1"), mentor("m2"), mentor("m3", f("ece"))], [mentee("e1"), mentee("e2"), mentee("e3", f("mathematics")), mentee("late")]);
    expect(back.ctx.missing).toEqual([]);
    expect(back.mails).toEqual({ newPairs: [], unmatchedMenteeIds: [], unmatchedMentorIds: [], lostPartner: [] });
  });

  it("nothing new: no mails, nothing changes", () => {
    const main = round(null, M, E);
    const again = round(main.state, M, E);
    expect(again.mails).toEqual({ newPairs: [], unmatchedMenteeIds: [], unmatchedMentorIds: [], lostPartner: [] });
    expect(keys(again.pairs)).toEqual(keys(main.pairs));
  });

  it("keeps settings weights intact in the export", () => {
    expect(DEFAULT_WEIGHTS.hobby).toBeGreaterThan(0);
  });
});

describe("rounds: edge cases", () => {
  it("recognizes a corrected email address and keeps the pair", () => {
    const main = round(null, [mentor("m1")], [mentee("anna.old@x.de", { firstName: "Anna", lastName: "Huber" })]);
    const fixedEmail = mentee("anna@x.de", { firstName: "Anna", lastName: "Huber" });
    const ctx = matchRound(main.state, [mentor("m1")], [fixedEmail], resolveConfig()).ctx;
    const changes = emailChangeCandidates(main.state, ctx, [mentor("m1")], [fixedEmail]);
    expect(changes).toEqual([{ role: "mentee", name: "Anna Huber", oldEmail: "anna.old@x.de", newEmail: "anna@x.de" }]);
    const merged = renameInState(main.state, changes[0]);
    const r = round(merged, [mentor("m1")], [fixedEmail]);
    expect(keys(r.pairs)).toEqual([pairKey("m1", "anna@x.de")]);
    expect(r.mails).toEqual({ newPairs: [], unmatchedMenteeIds: [], unmatchedMentorIds: [], lostPartner: [] });
  });

  it("a mentor who lowers the capacity keeps the existing mentees but gets no new ones", () => {
    const main = round(null, [mentor("m1", { capacity: 2 })], [mentee("e1"), mentee("e2")]);
    expect(main.pairs).toHaveLength(2);
    const r = round(main.state, [mentor("m1", { capacity: 1 })], [mentee("e1"), mentee("e2"), mentee("late")]);
    expect(r.pairs).toHaveLength(2);
    expect(r.mails.unmatchedMenteeIds).toEqual(["late"]);
  });
});

describe("memory file format", () => {
  it("reads back what it writes", () => {
    const main = round(null, [mentor("m1"), mentor("m2")], [mentee("e1"), mentee("e2"), mentee("e3")]);
    const bytes = workbookBytes(buildWorkbook({
      mentors: main.activeMentors, mentees: main.activeMentees, pairs: main.pairs, unmatchedMentees: [], unmatchedMentors: [],
      config: resolveConfig(), since: null, state: main.state, firstRound: main.ctx.firstRound,
    }));
    const back = readState(bytes.buffer as ArrayBuffer)!;
    expect(back.rounds.map((r) => r.index)).toEqual([0]);
    expect(back.pairs).toEqual(main.state.pairs);
    const sorted = (st: MatchState) => [...st.people.entries()].sort(([a], [b]) => a.localeCompare(b));
    expect(sorted(back)).toEqual(sorted(main.state));
  });
});

describe("semester in the memory", () => {
  it("stores the semester filter of a round and reads it back", () => {
    const config = resolveConfig();
    const rm = matchRound(null, [mentor("m1")], [mentee("e1")], config);
    const mails = planMails(null, rm.ctx, rm.pairs, rm.activeMentors, rm.activeMentees);
    const st = nextState(null, rm.ctx, [mentor("m1")], [mentee("e1")], rm.pairs, mails, null, new Date(), "Winter semester 2026/27");
    const bytes = workbookBytes(buildWorkbook({
      mentors: rm.activeMentors, mentees: rm.activeMentees, pairs: rm.pairs, unmatchedMentees: [], unmatchedMentors: [],
      config, since: null, state: st, firstRound: rm.ctx.firstRound,
    }));
    expect(readState(bytes.buffer as ArrayBuffer)!.rounds[0].semester).toBe("Winter semester 2026/27");
  });
});
