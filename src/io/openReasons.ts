/**
 * Why is a mentee without a mentor, or a mentor without a mentee?
 * Precise texts for the review step, so the user knows what to do.
 */
import { capacityOf, pairKey, resolveConfig } from "../engine/match";
import { scorePair } from "../engine/scoring";
import type { MatchConfig, Mentee, Mentor, Pair, UnmatchedMentee, UnmatchedMentor } from "../engine/types";

const name = (p: Mentor | Mentee) => `${p.firstName} ${p.lastName}`.trim();
const list = (people: (Mentor | Mentee)[]) =>
  people.length <= 2 ? people.map(name).join(" and ") : `${people.slice(0, 2).map(name).join(", ")} and ${people.length - 2} more`;

export interface OpenReason {
  text: string;
  /** true if the user can fix it right away (a free fitting partner exists). */
  actionable: boolean;
}

export function menteeOpenReason(
  mentee: Mentee,
  mentors: Mentor[],
  pairs: Pair[],
  forbidden: Set<string>,
  config: MatchConfig,
): OpenReason {
  if (!mentee.field) return { text: "Subject area unknown – choose it in step 1", actionable: false };
  const load = new Map<string, number>();
  for (const p of pairs) load.set(p.mentorId, (load.get(p.mentorId) ?? 0) + 1);
  const free = (m: Mentor) => (load.get(m.id) ?? 0) < capacityOf(m, config);
  const fitting = mentors.filter((m) => scorePair(m, mentee, config).compatible);

  // Best first, like the rules: same field, then score.
  const rank = (a: Mentor, b: Mentor) =>
    Number(b.field === mentee.field) - Number(a.field === mentee.field) ||
    scorePair(b, mentee, config).score - scorePair(a, mentee, config).score;
  const freeOk = fitting.filter((m) => free(m) && !forbidden.has(pairKey(m.id, mentee.id))).sort(rank);
  if (freeOk.length) {
    return { text: `${list(freeOk)} ${freeOk.length > 1 ? "have" : "has"} a free place – click to assign, or Re-optimize the rest`, actionable: true };
  }
  const freeReleased = fitting.filter((m) => free(m) && forbidden.has(pairKey(m.id, mentee.id)));
  if (freeReleased.length) {
    return { text: `Released from ${list(freeReleased)} earlier; all other fitting mentors are full`, actionable: true };
  }
  if (config.sameGenderHard) {
    const soft = resolveConfig({ ...config, sameGenderHard: false });
    const blockedByGender = mentors.filter((m) => free(m) && !scorePair(m, mentee, config).compatible && scorePair(m, mentee, soft).compatible);
    if (blockedByGender.length) {
      return {
        text: mentee.wantsSameGender ? "Wants a mentor of the same gender; none is free" : "The free mentors want a mentee of their own gender",
        actionable: false,
      };
    }
  }
  if (fitting.length) return { text: "All fitting mentors are full", actionable: false };
  return { text: "No mentor in a fitting field", actionable: false };
}

export function mentorOpenReason(
  mentor: Mentor,
  mentees: Mentee[],
  pairs: Pair[],
  forbidden: Set<string>,
  config: MatchConfig,
): OpenReason {
  const matched = new Set(pairs.map((p) => p.menteeId));
  const fitting = mentees.filter((m) => scorePair(mentor, m, config).compatible);
  const openOk = fitting
    .filter((m) => !matched.has(m.id) && !forbidden.has(pairKey(mentor.id, m.id)))
    .sort(
      (a, b) =>
        Number(b.field === mentor.field) - Number(a.field === mentor.field) ||
        scorePair(mentor, b, config).score - scorePair(mentor, a, config).score,
    );
  if (openOk.length) {
    return { text: `${list(openOk)} ${openOk.length > 1 ? "have" : "has"} no mentor yet – click to assign, or Re-optimize the rest`, actionable: true };
  }
  const openReleased = fitting.filter((m) => !matched.has(m.id) && forbidden.has(pairKey(mentor.id, m.id)));
  if (openReleased.length) return { text: `Released from ${list(openReleased)} earlier`, actionable: true };
  if (config.sameGenderHard) {
    const soft = resolveConfig({ ...config, sameGenderHard: false });
    const blockedByGender = mentees.filter((m) => !matched.has(m.id) && !scorePair(mentor, m, config).compatible && scorePair(mentor, m, soft).compatible);
    if (blockedByGender.length) {
      return {
        text: mentor.wantsSameGender ? "Wants a mentee of the same gender; none is open" : "The open mentees want a mentor of their own gender",
        actionable: false,
      };
    }
  }
  if (fitting.length) return { text: "All fitting mentees already have a mentor", actionable: false };
  return { text: "No mentee in a fitting field", actionable: false };
}

/**
 * Everybody without a partner after the review, on both sides, with a short reason for the result Excel.
 * No side is assumed to be the larger one.
 */
export function unmatchedWithReasons(
  mentors: Mentor[],
  mentees: Mentee[],
  pairs: Pair[],
  forbidden: Set<string>,
  config: MatchConfig,
): { mentees: UnmatchedMentee[]; mentors: UnmatchedMentor[] } {
  const fits = (mr: Mentor, me: Mentee) => !forbidden.has(pairKey(mr.id, me.id)) && scorePair(mr, me, config).compatible;
  const matchedMentees = new Set(pairs.map((p) => p.menteeId));
  const usedMentors = new Set(pairs.map((p) => p.mentorId));
  return {
    mentees: mentees
      .filter((m) => !matchedMentees.has(m.id))
      .map((m) => ({ id: m.id, reason: mentors.some((mr) => fits(mr, m)) ? "allMentorsFull" : "noCompatibleMentor" })),
    mentors: mentors
      .filter((m) => !usedMentors.has(m.id))
      .map((m) => ({ id: m.id, reason: mentees.some((me) => fits(m, me)) ? "allMenteesMatched" : "noCompatibleMentee" })),
  };
}
