import { describe, expect, it } from "vitest";
import { makePair, resolveConfig } from "../engine";
import type { Field, Mentee, Mentor } from "../engine/types";
import { menteeOpenReason, mentorOpenReason } from "./openReasons";

const mentor = (id: string, p: Partial<Mentor> = {}): Mentor => ({
  role: "mentor", id, email: id, firstName: id, lastName: "", gender: "male", birthDate: null, nationality: "",
  field: "mathematics", studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  germanSkills: true, capacity: 1, preferredCountry: "", availableFrom: null, ...p,
});
const mentee = (id: string, p: Partial<Mentee> = {}): Mentee => ({
  role: "mentee", id, email: id, firstName: id, lastName: "", gender: "female", birthDate: null, nationality: "",
  field: "mathematics" as Field, studyProgram: "", level: "msc", languages: [], hobbies: [], comments: "", registeredAt: null,
  homeCountry: "", homeUniversity: "", wantsGermanSpeaker: false, wantsSameGender: false, arrivalDate: null, ...p,
});
const config = resolveConfig();

describe("why somebody is open", () => {
  const max = mentor("Max");
  const zeynep = mentee("Zeynep");

  it("a free fitting mentor exists (after manual changes)", () => {
    expect(menteeOpenReason(zeynep, [max], [], new Set(), config)).toEqual({
      text: "Max has a free place – click to assign, or Re-optimize the rest", actionable: true,
    });
    expect(mentorOpenReason(max, [zeynep], [], new Set(), config).text).toBe("Zeynep has no mentor yet – click to assign, or Re-optimize the rest");
  });

  it("names mentors of the same field first", () => {
    const inf = mentor("Inf", { field: "informatics" });
    expect(menteeOpenReason(zeynep, [inf, max], [], new Set(), config).text).toMatch(/^Max and Inf have/);
  });

  it("the pair was released before", () => {
    expect(menteeOpenReason(zeynep, [max], [], new Set(["Max|Zeynep"]), config).text).toBe("Released from Max earlier; all other fitting mentors are full");
    expect(mentorOpenReason(max, [zeynep], [], new Set(["Max|Zeynep"]), config).text).toBe("Released from Zeynep earlier");
  });

  it("same-gender wish as a hard rule", () => {
    const hard = resolveConfig({ sameGenderHard: true });
    const z = mentee("Z", { wantsSameGender: true });
    expect(menteeOpenReason(z, [max], [], new Set(), hard).text).toBe("Wants a mentor of the same gender; none is free");
  });

  it("all full, or no fitting field", () => {
    const other = mentee("Other");
    const pairs = [makePair(max, other, config, false)];
    expect(menteeOpenReason(zeynep, [max], pairs, new Set(), config).text).toBe("All fitting mentors are full");
    expect(menteeOpenReason(mentee("E", { field: "ece" }), [max], [], new Set(), config).text).toBe("No mentor in a fitting field");
    expect(mentorOpenReason(mentor("Free"), [other], pairs, new Set(), config).text).toBe("All fitting mentees already have a mentor");
  });
});

describe("people without a partner – both sides", () => {
  it("gives reasons for mentees and for mentors, whichever side is larger", async () => {
    const { unmatchedWithReasons } = await import("./openReasons");
    // More mentors than mentees: one informatics mentor is left over, the ECE mentor has no fitting mentee.
    const A = mentor("A", { field: "informatics" });
    const B = mentor("B", { field: "informatics" });
    const E = mentor("E", { field: "ece" });
    const x = mentee("x", { field: "informatics" });
    const pairs = [makePair(A, x, config, false)];
    const r = unmatchedWithReasons([A, B, E], [x], pairs, new Set(), config);
    expect(r.mentees).toEqual([]);
    expect(r.mentors).toEqual([
      { id: "B", reason: "allMenteesMatched" },
      { id: "E", reason: "noCompatibleMentee" },
    ]);
    // More mentees than mentors: the mirror case.
    const y = mentee("y", { field: "informatics" });
    const z = mentee("z", { field: "ece" });
    const r2 = unmatchedWithReasons([A], [x, y, z], pairs, new Set(), config);
    expect(r2.mentees).toEqual([
      { id: "y", reason: "allMentorsFull" },
      { id: "z", reason: "noCompatibleMentor" },
    ]);
    expect(r2.mentors).toEqual([]);
  });
});
