import { describe, expect, it } from "vitest";
import { makePair, match, resolveConfig } from "../engine";
import type { Field, Mentee, Mentor } from "../engine/types";
import { applyMenteeChange, planMenteeChange } from "./manual";

const mentor = (id: string, p: Partial<Mentor> = {}): Mentor => ({
  role: "mentor", id, email: id, firstName: id, lastName: "", gender: "female", birthDate: null, nationality: "",
  field: "informatics", studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  germanSkills: true, capacity: 1, preferredCountry: "", availableFrom: null, ...p,
});
const mentee = (id: string, field: Field = "informatics"): Mentee => ({
  role: "mentee", id, email: id, firstName: id, lastName: "", gender: "male", birthDate: null, nationality: "",
  field, studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  homeCountry: "", homeUniversity: "", wantsGermanSpeaker: false, wantsSameGender: false, arrivalDate: null,
});

const config = resolveConfig();
const pairsOf = (list: [string, string][], mentors: Mentor[], mentees: Mentee[]) =>
  list.map(([a, b]) => makePair(mentors.find((m) => m.id === a)!, mentees.find((m) => m.id === b)!, config, false));

describe("manual change from the mentor's side", () => {
  const A = mentor("A");
  const B = mentor("B");
  const ece = mentor("E", { field: "ece" });
  const anna = mentee("anna");
  const ben = mentee("ben");
  const open = mentee("open");
  const mentors = [A, B, ece];
  const mentees = [anna, ben, open];
  const pairs = pairsOf([["A", "anna"], ["B", "ben"]], mentors, mentees);
  const pin = (m: string, e: string) => makePair(mentors.find((x) => x.id === m)!, mentees.find((x) => x.id === e)!, config, true);

  it("swap: two mentors exchange their mentees", () => {
    const c = planMenteeChange(pairs, new Set(), mentors, mentees, config, "A", "ben", "anna");
    expect(c).toMatchObject({ kind: "swap", fromMentorId: "B", oldMenteeTo: "B" });
    const next = applyMenteeChange(pairs, c, pin);
    expect(next.map((p) => `${p.mentorId}-${p.menteeId}`).sort()).toEqual(["A-ben", "B-anna"]);
    expect(next.every((p) => p.locked)).toBe(true);
  });

  it("replace with a mentee without mentor: the old mentee is then without a mentor", () => {
    const c = planMenteeChange(pairs, new Set(), mentors, mentees, config, "A", "open", "anna");
    expect(c).toMatchObject({ kind: "replace", oldMenteeTo: null, forbid: [{ mentorId: "A", menteeId: "anna" }] });
    const next = applyMenteeChange(pairs, c, pin);
    expect(next.map((p) => `${p.mentorId}-${p.menteeId}`).sort()).toEqual(["A-open", "B-ben"]);
  });

  it("no swap if the old mentee does not fit the other mentor", () => {
    const eceMentee = mentee("x", "ece");
    const ps = pairsOf([["A", "anna"], ["E", "x"]], mentors, [...mentees, eceMentee]);
    const c = planMenteeChange(ps, new Set(), mentors, [...mentees, eceMentee], config, "E", "anna", "x");
    expect(c).toMatchObject({ kind: "take", fromMentorId: "A", oldMenteeTo: null });
  });

  it("no swap into a pair from an earlier round", () => {
    const c = planMenteeChange(pairs, new Set(["B|ben"]), mentors, mentees, config, "A", "ben", "anna");
    expect(c.kind).toBe("take");
  });

  it("add: a mentor with a free place gets an extra mentee", () => {
    const c = planMenteeChange(pairs, new Set(), mentors, mentees, config, "A", "open", null);
    expect(c).toMatchObject({ kind: "add", remove: ["open"] });
    expect(applyMenteeChange(pairs, c, pin)).toHaveLength(3);
  });

  it("the result keeps working with the matcher (pinned pairs stay)", () => {
    const c = planMenteeChange(pairs, new Set(), mentors, mentees, config, "A", "ben", "anna");
    const next = applyMenteeChange(pairs, c, pin);
    const r = match({ mentors, mentees, locked: next.map((p) => ({ mentorId: p.mentorId, menteeId: p.menteeId })) });
    expect(r.pairs.filter((p) => p.locked).map((p) => `${p.mentorId}-${p.menteeId}`).sort()).toEqual(["A-ben", "B-anna"]);
  });
});
