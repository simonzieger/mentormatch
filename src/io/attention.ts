/**
 * Which pairs need a human look in the review step?
 * Only real problems: a broken rule, another field, a wish that is not met,
 * a mentor who arrives much later, or a mentor with more mentees than places.
 * Small things (age gap, a few days later) are not listed, so the list stays short.
 */
import { capacityOf } from "../engine/match";
import type { MatchConfig, Mentor, Pair } from "../engine/types";
import { blockerText } from "./format";

/** From this many days after the mentee's arrival, a later mentor counts as a problem. */
export const LATE_DAYS = 14;

export function attentionReasons(pair: Pair, mentor: Mentor | undefined, load: number, config: MatchConfig): string[] {
  const out: string[] = [];
  if (pair.blocker) out.push(blockerText(pair));
  for (const r of pair.reasons) {
    if (r.code === "crossField") out.push("Other field");
    else if (r.code === "genderWishMissed") out.push("Same-gender wish not met");
    else if (r.code === "germanWishMissed") out.push("German wish not met");
    else if (r.code === "lateAvailability" && Number(r.detail) >= LATE_DAYS) out.push(`Mentor arrives ${r.detail} days later`);
  }
  if (mentor && load > capacityOf(mentor, config)) out.push("Mentor over capacity");
  return out;
}

/** Mentee ids of all pairs that need a look, with the reasons. */
export function pairsNeedingLook(pairs: Pair[], mentors: Mentor[], config: MatchConfig): Map<string, string[]> {
  const byId = new Map(mentors.map((m) => [m.id, m]));
  const load = new Map<string, number>();
  for (const p of pairs) load.set(p.mentorId, (load.get(p.mentorId) ?? 0) + 1);
  const out = new Map<string, string[]>();
  for (const p of pairs) {
    const reasons = attentionReasons(p, byId.get(p.mentorId), load.get(p.mentorId) ?? 0, config);
    if (reasons.length) out.set(p.menteeId, reasons);
  }
  return out;
}
