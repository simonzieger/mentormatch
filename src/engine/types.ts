/**
 * Core data model of the matching engine.
 * The engine knows nothing about Excel, Confluence or the UI:
 * it only works with these plain objects.
 */

export type Field = "informatics" | "mathematics" | "ece";
export type Gender = "female" | "male" | "diverse" | "unknown";
export type Level = "bsc" | "msc" | "exchange" | "unknown";

interface PersonBase {
  /** Stable id. The importer uses the lower-case email address. */
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  gender: Gender;
  birthDate: Date | null;
  /** Normalized English country name, "" if unknown. */
  nationality: string;
  field: Field | null;
  studyProgram: string;
  level: Level;
  /** Normalized language names in the order the person gave them. */
  languages: string[];
  /** Hobby labels (as in the form) in order of priority. */
  hobbies: string[];
  comments: string;
  registeredAt: Date | null;
  /** Wish for a partner of the same gender (mentees always had it; mentors since the one-page form). */
  wantsSameGender?: boolean;
}

export interface Mentor extends PersonBase {
  role: "mentor";
  germanSkills: boolean;
  /** Maximum number of mentees the mentor accepts (form: 1, 2 or 3). */
  capacity: number;
  preferredCountry: string;
  availableFrom: Date | null;
}

export interface Mentee extends PersonBase {
  role: "mentee";
  homeCountry: string;
  homeUniversity: string;
  wantsGermanSpeaker: boolean;
  wantsSameGender: boolean;
  arrivalDate: Date | null;
}

export type Person = Mentor | Mentee;

export interface Weights {
  /** Points for one shared hobby (top priority on both sides). */
  hobby: number;
  /** Points for hobbies from the same interest area. */
  hobbyArea: number;
  /** Points for one shared language (English is ignored). */
  language: number;
  /** Bonus/penalty for the mentee's wish for a German-speaking mentor. */
  germanWish: number;
  /** Penalty if the mentee's same-gender wish is not met. */
  genderWish: number;
  /** Bonus if the mentor's preferred country fits the mentee. */
  preferredCountry: number;
  /** Bonus for the same study program. */
  sameProgram: number;
  /** Bonus for the same level (BSc/MSc). */
  sameLevel: number;
  /** Maximum penalty if the mentor is in Munich only after the mentee arrives. */
  availability: number;
  /** Maximum penalty for a large age gap. */
  ageGap: number;
}

/**
 * What the engine accepts first when not every mentee can get a
 * same-field mentor of their own:
 *  - "crossFieldFirst": a Mathematics <-> Informatics match before any mentor gets a 2nd mentee
 *  - "secondMenteeFirst": a 2nd mentee for a same-field mentor before a cross-field match
 */
/** What happens if there are too few mentors: one rule in the app, stored as `crossFieldPairs` and `fallbackOrder`. */
export type Shortage = "mixFirst" | "secondFirst" | "neverMix";
export const shortageOf = (c: MatchConfig): Shortage =>
  !c.crossFieldPairs.length ? "neverMix" : c.fallbackOrder === "secondMenteeFirst" ? "secondFirst" : "mixFirst";
export const withShortage = (c: MatchConfig, s: Shortage): MatchConfig => ({
  ...c,
  crossFieldPairs: s === "neverMix" ? [] : [["informatics", "mathematics"]],
  fallbackOrder: s === "secondFirst" ? "secondMenteeFirst" : "crossFieldFirst",
});
export const SHORTAGE_TEXT: Record<Shortage, string> = {
  mixFirst: "Mix Mathematics and Informatics first, then second mentees",
  secondFirst: "Second mentees first, then mix Mathematics and Informatics",
  neverMix: "Only second mentees, never mix",
};

export type FallbackOrder = "crossFieldFirst" | "secondMenteeFirst";

export interface MatchConfig {
  /** Field pairs that may be matched across, if necessary. Order does not matter. */
  crossFieldPairs: [Field, Field][];
  /** If true, a same-gender wish is a hard rule and not only a strong preference. */
  sameGenderHard: boolean;
  fallbackOrder: FallbackOrder;
  /** Languages that do not count (in addition to English), e.g. ids that almost everybody gives. */
  ignoreLanguages?: string[];
  /** Optional global cap. null = every mentor's own capacity from the form. */
  maxMenteesPerMentor: number | null;
  weights: Weights;
}

export const DEFAULT_WEIGHTS: Weights = {
  hobby: 12,
  hobbyArea: 3,
  language: 8,
  germanWish: 15,
  genderWish: 30,
  preferredCountry: 10,
  sameProgram: 6,
  sameLevel: 4,
  availability: 10,
  ageGap: 6,
};

export const DEFAULT_CONFIG: MatchConfig = {
  crossFieldPairs: [["informatics", "mathematics"]],
  sameGenderHard: false,
  fallbackOrder: "crossFieldFirst",
  maxMenteesPerMentor: null,
  weights: DEFAULT_WEIGHTS,
};

/** One line of the explanation why a pair has its score. */
export interface Reason {
  code:
    | "crossField"
    | "hobby"
    | "hobbyArea"
    | "language"
    | "germanWishMet"
    | "germanWishMissed"
    | "genderWishMissed"
    | "preferredCountry"
    | "sameProgram"
    | "sameLevel"
    | "lateAvailability"
    | "ageGap";
  points: number;
  /** Human-readable detail, e.g. the shared hobby or language. */
  detail?: string;
}

export interface PairScore {
  compatible: boolean;
  /** Why the pair is not allowed (only if compatible = false). */
  blocker?: "field" | "gender" | "missingField" | "self";
  score: number;
  reasons: Reason[];
}

export interface Pair {
  mentorId: string;
  menteeId: string;
  score: number;
  reasons: Reason[];
  /** true if the user fixed this pair by hand. */
  locked: boolean;
  /** Set if the user locked a pair that breaks a hard rule. */
  blocker?: PairScore["blocker"];
}

export interface UnmatchedMentee {
  id: string;
  reason: "noCompatibleMentor" | "allMentorsFull";
}

/** A mentor without any mentee, and why. */
export interface UnmatchedMentor {
  id: string;
  reason: "noCompatibleMentee" | "allMenteesMatched";
}

export interface MatchResult {
  pairs: Pair[];
  unmatchedMentees: UnmatchedMentee[];
  /** Mentors without any mentee, with the reason. */
  unmatchedMentors: UnmatchedMentor[];
  /** The same mentors, ids only. */
  unmatchedMentorIds: string[];
  stats: {
    mentees: number;
    mentors: number;
    matched: number;
    crossField: number;
    mentorsWithSeveral: number;
    averageScore: number;
  };
}

export interface MatchInput {
  mentors: Mentor[];
  mentees: Mentee[];
  config?: Partial<MatchConfig>;
  /** Pairs fixed by the user. They are kept as they are. */
  locked?: { mentorId: string; menteeId: string }[];
  /**
   * Smaller number = higher priority. Example: 0 = registered on time, 1 = first late round, ...
   * When there are not enough places, mentees with a smaller number get a mentor first.
   */
  menteePriority?: Record<string, number>;
  /** Smaller number = waits longer. Such mentors get new mentees first (lowest rule, above score). */
  mentorPriority?: Record<string, number>;
  /** Pairs the user does not want. Keys: `${mentorId}|${menteeId}`. */
  forbidden?: Set<string> | string[];
}
