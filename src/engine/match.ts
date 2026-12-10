/**
 * Assignment of mentees to mentors.
 *
 * Model (min-cost max-flow):
 *   source -> each mentee (capacity 1)
 *   mentee -> each compatible mentor (capacity 1, cost = maxScore - score [+ CROSS])
 *   mentor -> sink, one edge per slot; the k-th extra slot costs k * SLOT
 *
 * The costs are built in tiers, so the rules are strict priorities
 * (lexicographic order), not trade-offs against hobby points:
 *   1. As many mentees as possible get a mentor (maximum flow).
 *   2. Mentees with a higher priority (e.g. registered on time) get a mentor
 *      before mentees with a lower priority (late registrations).
 *   3. + 4. As few "fallbacks" as possible, in the configured order:
 *      default: first avoid 2nd/3rd mentees, then avoid cross-field matches.
 *      (A 3rd mentee costs more than two 2nd mentees, so the load is spread.)
 *   5. Mentors who wait longer (higher priority) get new mentees first.
 *   6. Among the remaining solutions, the sum of all pair scores is maximal
 *      (global optimum, not greedy).
 *
 * Rule 2 never costs a match: in bipartite matching, a maximum matching
 * exists that covers every matchable set of preferred mentees (matroid property).
 */
import { MinCostFlow } from "./mincostflow";
import { scorePair } from "./scoring";
import {
  DEFAULT_CONFIG,
  DEFAULT_WEIGHTS,
  type MatchConfig,
  type MatchInput,
  type MatchResult,
  type Mentee,
  type Mentor,
  type Pair,
  type PairScore,
  type UnmatchedMentee,
  type UnmatchedMentor,
} from "./types";

const SCALE = 10; // scores have one decimal place; the flow works with integers

export const pairKey = (mentorId: string, menteeId: string) => `${mentorId}|${menteeId}`;

export function resolveConfig(partial?: Partial<MatchConfig>): MatchConfig {
  return {
    ...DEFAULT_CONFIG,
    ...partial,
    weights: { ...DEFAULT_WEIGHTS, ...(partial?.weights ?? {}) },
  };
}

export function capacityOf(mentor: Mentor, config: MatchConfig): number {
  return config.maxMenteesPerMentor == null
    ? mentor.capacity
    : Math.min(mentor.capacity, config.maxMenteesPerMentor);
}

export function match(input: MatchInput): MatchResult {
  const config = resolveConfig(input.config);
  const { mentors, mentees } = input;
  const forbidden = new Set(input.forbidden ?? []);
  const mentorById = new Map(mentors.map((m) => [m.id, m]));
  const menteeById = new Map(mentees.map((m) => [m.id, m]));

  // ---- 1. locked pairs are kept as they are
  const pairs: Pair[] = [];
  const lockedCount = new Map<string, number>();
  const lockedMentees = new Set<string>();
  for (const l of input.locked ?? []) {
    const mentor = mentorById.get(l.mentorId);
    const mentee = menteeById.get(l.menteeId);
    if (!mentor || !mentee || lockedMentees.has(mentee.id)) continue;
    lockedMentees.add(mentee.id);
    lockedCount.set(mentor.id, (lockedCount.get(mentor.id) ?? 0) + 1);
    pairs.push(toPair(mentor, mentee, scorePair(mentor, mentee, config), true));
  }

  // ---- 2. all allowed edges
  const open = mentees.filter((m) => !lockedMentees.has(m.id));
  const edges: { i: number; j: number; s: PairScore }[] = [];
  const hasCandidate = new Set<string>();
  open.forEach((mentee, i) =>
    mentors.forEach((mentor, j) => {
      if (forbidden.has(pairKey(mentor.id, mentee.id))) return;
      const s = scorePair(mentor, mentee, config);
      if (!s.compatible) return;
      hasCandidate.add(mentee.id);
      edges.push({ i, j, s });
    }),
  );

  // ---- 3. flow network
  const source = 0;
  const menteeNode = (i: number) => 1 + i;
  const mentorNode = (j: number) => 1 + open.length + j;
  const sink = 1 + open.length + mentors.length;
  const net = new MinCostFlow(sink + 1);

  // Tier sizes: one unit of a higher tier outweighs everything in the tiers below.
  // Order (highest first): mentee priority > fallback 1 > fallback 2 > mentor waiting time > score.
  const scaled = edges.map((e) => Math.round(e.s.score * SCALE));
  let maxS = 0;
  let minS = 0;
  for (const v of scaled) {
    if (v > maxS) maxS = v;
    if (v < minS) minS = v;
  }
  const n = open.length;
  let bound = (maxS - minS) * n; // largest possible total of the score part
  const tier = (maxUnits: number) => {
    if (maxUnits <= 0) return 0;
    const unit = bound + 1;
    bound = unit * maxUnits + bound;
    return unit;
  };
  const menteeRank = denseRank(open.map((m) => input.menteePriority?.[m.id] ?? 0));
  const mentorRank = denseRank(mentors.map((m) => input.mentorPriority?.[m.id] ?? 0));
  const MENTOR_WAIT = tier((Math.max(0, ...mentorRank) || 0) * n);
  const lower = tier(2 * n);
  const upper = tier(2 * n);
  const PRIORITY = tier((Math.max(0, ...menteeRank) || 0) * n);
  if (bound > Number.MAX_SAFE_INTEGER / 8) throw new Error("Too many priority levels for an exact calculation.");
  const crossFirst = config.fallbackOrder === "crossFieldFirst";
  const CROSS = crossFirst ? lower : upper;
  const SLOT = crossFirst ? upper : lower;

  open.forEach((_, i) => net.addEdge(source, menteeNode(i), 1, menteeRank[i] * PRIORITY));
  const edgeIds = edges.map((e, idx) => {
    const cross = open[e.i].field !== mentors[e.j].field;
    return net.addEdge(
      menteeNode(e.i),
      mentorNode(e.j),
      1,
      maxS - scaled[idx] + (cross ? CROSS : 0) + mentorRank[e.j] * MENTOR_WAIT,
    );
  });
  mentors.forEach((mentor, j) => {
    const used = lockedCount.get(mentor.id) ?? 0;
    for (let k = used; k < capacityOf(mentor, config); k++) net.addEdge(mentorNode(j), sink, 1, k * SLOT);
  });

  net.run(source, sink);

  // ---- 4. read the result
  const matched = new Set(lockedMentees);
  edges.forEach((e, idx) => {
    if (net.flowOn(edgeIds[idx]) > 0) {
      pairs.push(toPair(mentors[e.j], open[e.i], e.s, false));
      matched.add(open[e.i].id);
    }
  });

  const unmatchedMentees: UnmatchedMentee[] = mentees
    .filter((m) => !matched.has(m.id))
    .map((m) => ({ id: m.id, reason: hasCandidate.has(m.id) ? "allMentorsFull" : "noCompatibleMentor" }));

  const usedMentors = new Set(pairs.map((p) => p.mentorId));
  const unmatchedMentors: UnmatchedMentor[] = mentors
    .filter((m) => !usedMentors.has(m.id))
    .map((m) => ({
      id: m.id,
      reason: mentees.some((e) => !forbidden.has(pairKey(m.id, e.id)) && scorePair(m, e, config).compatible)
        ? "allMenteesMatched"
        : "noCompatibleMentee",
    }));

  return {
    pairs: sortPairs(pairs, mentors),
    unmatchedMentees,
    unmatchedMentors,
    unmatchedMentorIds: unmatchedMentors.map((u) => u.id),
    stats: computeStats(pairs, mentors, mentees),
  };
}

/** Key figures of a set of pairs (also used after manual changes). */
export function computeStats(pairs: Pair[], mentors: Mentor[], mentees: Mentee[]): MatchResult["stats"] {
  const mentorById = new Map(mentors.map((m) => [m.id, m]));
  const menteeById = new Map(mentees.map((m) => [m.id, m]));
  const load = new Map<string, number>();
  for (const p of pairs) load.set(p.mentorId, (load.get(p.mentorId) ?? 0) + 1);
  return {
    mentees: mentees.length,
    mentors: mentors.length,
    matched: pairs.length,
    crossField: pairs.filter((p) => mentorById.get(p.mentorId)?.field !== menteeById.get(p.menteeId)?.field).length,
    mentorsWithSeveral: [...load.values()].filter((n) => n > 1).length,
    averageScore: pairs.length ? Math.round((pairs.reduce((s, p) => s + p.score, 0) / pairs.length) * 10) / 10 : 0,
  };
}

/** Builds one pair, also if it breaks a hard rule (manual choice of the user). */
export function makePair(mentor: Mentor, mentee: Mentee, config: Partial<MatchConfig> | undefined, locked: boolean): Pair {
  return toPair(mentor, mentee, scorePair(mentor, mentee, resolveConfig(config)), locked);
}

function toPair(mentor: Mentor, mentee: Mentee, s: PairScore, locked: boolean): Pair {
  return {
    mentorId: mentor.id,
    menteeId: mentee.id,
    score: s.compatible ? s.score : 0,
    reasons: s.reasons,
    locked,
    ...(s.compatible ? {} : { blocker: s.blocker }),
  };
}

/** Priority values -> 0, 1, 2, ... (smallest value = 0 = highest priority). */
function denseRank(values: number[]): number[] {
  const order = [...new Set(values)].sort((a, b) => a - b);
  return values.map((v) => order.indexOf(v));
}

/** Pairs in the order of the mentor list, so that a mentor's mentees are together. */
function sortPairs(pairs: Pair[], mentors: Mentor[]): Pair[] {
  const order = new Map(mentors.map((m, i) => [m.id, i]));
  return [...pairs].sort((a, b) => (order.get(a.mentorId) ?? 0) - (order.get(b.mentorId) ?? 0));
}

/** All mentees for one mentor, best first. Used for manual changes in the UI. */
export function candidatesForMentor(
  mentor: Mentor,
  mentees: Mentee[],
  config?: Partial<MatchConfig>,
): { mentee: Mentee; score: PairScore }[] {
  const c = resolveConfig(config);
  return mentees
    .map((mentee) => ({ mentee, score: scorePair(mentor, mentee, c) }))
    .sort((a, b) => {
      if (a.score.compatible !== b.score.compatible) return a.score.compatible ? -1 : 1;
      return b.score.score - a.score.score;
    });
}

/** All mentors for one mentee, best first. Used for manual changes in the UI. */
export function candidatesFor(
  mentee: Mentee,
  mentors: Mentor[],
  config?: Partial<MatchConfig>,
): { mentor: Mentor; score: PairScore }[] {
  const c = resolveConfig(config);
  return mentors
    .map((mentor) => ({ mentor, score: scorePair(mentor, mentee, c) }))
    .sort((a, b) => {
      if (a.score.compatible !== b.score.compatible) return a.score.compatible ? -1 : 1;
      return b.score.score - a.score.score;
    });
}
