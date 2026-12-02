/**
 * mentormatch engine – capacity-aware, explainable mentor/mentee matching.
 * Pure TypeScript, no dependencies. Can be used without the UI.
 *
 *   import { match } from "./engine";
 *   const result = match({ mentors, mentees });
 */
export * from "./types";
export * from "./normalize";
export { scorePair, fieldsCompatible } from "./scoring";
export { match, candidatesFor, candidatesForMentor, resolveConfig, capacityOf, pairKey, makePair, computeStats } from "./match";
export { MinCostFlow } from "./mincostflow";
