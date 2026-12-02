/**
 * Manual change from the mentor's side: give a mentor another (or an extra) mentee.
 * Used for the preview in the panel and for the change itself, so both always agree.
 */
import { pairKey } from "../engine/match";
import { scorePair } from "../engine/scoring";
import type { MatchConfig, Mentee, Mentor, Pair } from "../engine/types";

export type ChangeKind =
  | "add" //      mentee had no mentor, becomes an extra mentee of this mentor
  | "replace" //  mentee had no mentor, replaces the current mentee (who is then without a mentor)
  | "take" //     mentee comes from mentor X; X just has one mentee less (or the old mentee does not fit X)
  | "swap"; //    mentee comes from mentor X, and the old mentee goes to X

export interface MenteeChange {
  kind: ChangeKind;
  /** Mentor the new mentee had before (null if none). */
  fromMentorId: string | null;
  /** The mentee who leaves this mentor (only when replacing). */
  oldMenteeId: string | null;
  /** Where the old mentee goes: mentor id, or null = without a mentor. */
  oldMenteeTo: string | null;
  /** Mentee ids whose current pair is removed. */
  remove: string[];
  /** New pairs (pinned). */
  add: { mentorId: string; menteeId: string }[];
  /** Pairs that are not suggested again. */
  forbid: { mentorId: string; menteeId: string }[];
}

export function planMenteeChange(
  pairs: Pair[],
  fixed: Set<string>,
  mentors: Mentor[],
  mentees: Mentee[],
  config: MatchConfig,
  mentorId: string,
  newMenteeId: string,
  replaceMenteeId: string | null,
): MenteeChange {
  const from = pairs.find((p) => p.menteeId === newMenteeId)?.mentorId ?? null;
  const fromMentorId = from && from !== mentorId ? from : null;
  const remove = [newMenteeId];
  const add = [{ mentorId, menteeId: newMenteeId }];
  const forbid: { mentorId: string; menteeId: string }[] = [];

  if (!replaceMenteeId) {
    return { kind: fromMentorId ? "take" : "add", fromMentorId, oldMenteeId: null, oldMenteeTo: null, remove, add, forbid };
  }

  remove.push(replaceMenteeId);
  const fromMentor = mentors.find((m) => m.id === fromMentorId);
  const oldMentee = mentees.find((m) => m.id === replaceMenteeId);
  const canSwap =
    !!fromMentor && !!oldMentee && !fixed.has(pairKey(fromMentor.id, newMenteeId)) && scorePair(fromMentor, oldMentee, config).compatible;
  if (canSwap) {
    add.push({ mentorId: fromMentor!.id, menteeId: replaceMenteeId });
    return { kind: "swap", fromMentorId, oldMenteeId: replaceMenteeId, oldMenteeTo: fromMentor!.id, remove, add, forbid };
  }
  forbid.push({ mentorId, menteeId: replaceMenteeId });
  return { kind: fromMentorId ? "take" : "replace", fromMentorId, oldMenteeId: replaceMenteeId, oldMenteeTo: null, remove, add, forbid };
}

/** Applies a change to the pair list. New pairs are pinned. */
export function applyMenteeChange(
  pairs: Pair[],
  change: Pick<MenteeChange, "remove" | "add">,
  makePinned: (mentorId: string, menteeId: string) => Pair,
): Pair[] {
  const touched = new Set(change.remove);
  return [...pairs.filter((p) => !touched.has(p.menteeId)), ...change.add.map((a) => makePinned(a.mentorId, a.menteeId))];
}
