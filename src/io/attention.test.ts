import { describe, expect, it } from "vitest";
import { makePair, resolveConfig } from "../engine";
import type { Field, Mentee, Mentor } from "../engine/types";
import { pairsNeedingLook } from "./attention";

const mentor = (id: string, p: Partial<Mentor> = {}): Mentor => ({
  role: "mentor", id, email: id, firstName: id, lastName: "", gender: "female", birthDate: null, nationality: "",
  field: "informatics", studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  germanSkills: true, capacity: 1, preferredCountry: "", availableFrom: null, ...p,
});
const mentee = (id: string, field: Field = "informatics", p: Partial<Mentee> = {}): Mentee => ({
  role: "mentee", id, email: id, firstName: id, lastName: "", gender: "male", birthDate: null, nationality: "",
  field, studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  homeCountry: "", homeUniversity: "", wantsGermanSpeaker: false, wantsSameGender: false, arrivalDate: null, ...p,
});
const config = resolveConfig();

describe("pairs that need a look", () => {
  it("lists only real problems", () => {
    const A = mentor("A", { capacity: 1 });
    const M = mentor("M", { field: "mathematics" });
    const L = mentor("L", { availableFrom: new Date(2026, 9, 20) });
    const S = mentor("S", { availableFrom: new Date(2026, 9, 5) });
    const ok = mentee("ok");
    const cross = mentee("cross");
    const gender = mentee("gender", "informatics", { wantsSameGender: true });
    const late = mentee("late", "informatics", { arrivalDate: new Date(2026, 9, 1) });
    const slightlyLate = mentee("slightly", "informatics", { arrivalDate: new Date(2026, 9, 1) });
    const pairs = [
      makePair(A, ok, config, false),
      makePair(A, gender, config, false), // A is full now: over capacity, and the gender wish is missed
      makePair(M, cross, config, false),
      makePair(L, late, config, false),
      makePair(S, slightlyLate, config, false),
    ];
    const look = pairsNeedingLook(pairs, [A, M, L, S], config);
    expect(look.get("ok")).toEqual(["Mentor over capacity"]);
    expect(look.get("gender")).toEqual(["Same-gender wish not met", "Mentor over capacity"]);
    expect(look.get("cross")).toEqual(["Other field"]);
    expect(look.get("late")).toEqual(["Mentor arrives 19 days later"]);
    expect(look.has("slightly")).toBe(false);
  });

  it("flags a manual pair against the rules", () => {
    const E = mentor("E", { field: "ece" });
    const x = mentee("x");
    const look = pairsNeedingLook([makePair(E, x, config, true)], [E], config);
    expect(look.get("x")?.[0]).toMatch(/Field does not fit/);
  });
});
