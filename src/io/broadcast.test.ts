import { describe, expect, it } from "vitest";
import { resolveConfig } from "../engine";
import type { Mentee, Mentor } from "../engine/types";
import { DEFAULT_FILTER, bccChunks, broadcastDrafts, filterRecipients, mergeRows, recipientsFromState } from "./broadcast";
import { DEFAULT_MAIL_SETTINGS } from "./email";
import { matchRound, nextState, planMails } from "./rounds";

const mentor = (id: string, p: Partial<Mentor> = {}): Mentor => ({
  role: "mentor", id, email: id, firstName: id.toUpperCase(), lastName: "M", gender: "female", birthDate: null, nationality: "",
  field: "informatics", studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  germanSkills: true, capacity: 2, preferredCountry: "", availableFrom: null, ...p,
});
const mentee = (id: string, p: Partial<Mentee> = {}): Mentee => ({
  role: "mentee", id, email: id, firstName: id.toUpperCase(), lastName: "E", gender: "male", birthDate: null, nationality: "",
  field: "informatics", studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  homeCountry: "", homeUniversity: "", wantsGermanSpeaker: false, wantsSameGender: false, arrivalDate: null, ...p,
});

function stateOf(mentors: Mentor[], mentees: Mentee[], withdrawn: string[] = []) {
  const main = matchRound(null, mentors, mentees, resolveConfig(), { withdrawnNow: new Set(withdrawn) });
  const plan = planMails(null, main.ctx, main.pairs, main.activeMentors, main.activeMentees);
  return nextState(null, main.ctx, mentors, mentees, main.pairs, plan, null);
}

describe("broadcast", () => {
  const s = DEFAULT_MAIL_SETTINGS;
  const state = stateOf(
    [mentor("m1"), mentor("ece1", { field: "ece" })],
    [mentee("e1"), mentee("e2"), mentee("e3", { field: "mathematics" }), mentee("gone")],
    ["gone"],
  );
  const all = recipientsFromState(state);

  it("lists everybody with status and partner names", () => {
    expect(all).toHaveLength(6);
    const m1 = all.find((r) => r.email === "m1")!;
    expect(m1.partnerCount).toBe(2);
    expect(m1.partnerNames).toContain("E1 E");
  });

  it("filters: withdrawn people are left out by default", () => {
    const list = filterRecipients(all, DEFAULT_FILTER);
    expect(list.map((r) => r.email)).not.toContain("gone");
    expect(filterRecipients(all, { ...DEFAULT_FILTER, roles: { mentor: true, mentee: false } }).every((r) => r.role === "mentor")).toBe(true);
    expect(filterRecipients(all, { ...DEFAULT_FILTER, fields: { informatics: false, mathematics: false, ece: true } }).map((r) => r.email)).toEqual(["ece1"]);
  });

  it("personalizes: partners for matched people, another text for the others", () => {
    const drafts = broadcastDrafts(s, filterRecipients(all, DEFAULT_FILTER));
    const m1 = drafts.find((d) => d.to[0] === "m1")!;
    expect(m1.body).toContain("Dear M1,");
    expect(m1.body).toContain("meet your mentees");
    const ece = drafts.find((d) => d.to[0] === "ece1")!;
    expect(ece.body).toContain("MIX Mentoring Program");
    expect(ece.body).toContain("Everybody is welcome");
    expect(drafts.every((d) => d.cc.length === 0)).toBe(true);
  });

  it("builds a Word merge list and BCC groups", () => {
    const list = filterRecipients(all, DEFAULT_FILTER);
    const { headers, rows } = mergeRows(s, list);
    expect(headers[0]).toBe("Email");
    expect(rows).toHaveLength(list.length);
    expect(bccChunks(list, 2)).toHaveLength(Math.ceil(list.length / 2));
  });
});
