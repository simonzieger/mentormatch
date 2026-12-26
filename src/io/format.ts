/** Display texts shared by the UI and the Excel export. */
import { isOpaqueId } from "../engine/normalize";
import type { Field, Mentee, Mentor, Pair, Reason, UnmatchedMentee, UnmatchedMentor } from "../engine/types";

export const FIELD_NAME: Record<Field, string> = {
  informatics: "Informatics",
  mathematics: "Mathematics",
  ece: "ECE",
};

export const fieldName = (f: Field | null) => (f ? FIELD_NAME[f] : "unknown");

const AREA_NAME: Record<string, string> = {
  outdoors: "outdoors",
  sports: "sports",
  culture: "culture",
  creative: "creative",
  games: "games",
  social: "social/travel",
};

/** Short hobby label: "hiking / trekking / backpacking / ..." -> "hiking". */
export const shortHobby = (h: string) => h.split("/")[0].replace(/\(.*\)/, "").trim();

export function reasonText(r: Reason): string {
  switch (r.code) {
    case "crossField": return "Other field (Math↔Informatics)";
    case "hobby": return isOpaqueId(r.detail) ? "Shared hobby" : `Hobby: ${shortHobby(r.detail ?? "")}`;
    case "hobbyArea": return `Interests: ${AREA_NAME[r.detail ?? ""] ?? r.detail}`;
    case "language": return isOpaqueId(r.detail) ? "Shared language" : `Language: ${r.detail}`;
    case "germanWishMet": return "German wish met";
    case "germanWishMissed": return "German wish not met";
    case "genderWishMissed": return "Same-gender wish not met";
    case "preferredCountry": return `Preferred country: ${r.detail}`;
    case "sameProgram": return "Same study program";
    case "sameLevel": return `Same level (${r.detail})`;
    case "lateAvailability": return `Mentor available ${r.detail} days after arrival`;
    case "ageGap": return `Age gap ${r.detail} years`;
  }
}

export const isWarning = (r: Reason) => r.points < 0 || r.code === "crossField";

/** From this many days after the mentee's arrival, a later mentor counts as a problem ("Needs a look"). */
export const LATE_DAYS = 14;
/** Small minus points that are no problem (a mentor a few days later): grey, not orange. */
export const isMinor = (r: Reason) => r.code === "lateAvailability" && Number(r.detail) < LATE_DAYS;
/** Chip colour of a reason: good, minor (grey) or a warning. */
export const chipClass = (r: Reason) => (isMinor(r) ? "minor" : isWarning(r) ? "bad" : "good");

/** What two people share, short, for the list of pairs: "Climbing, Spanish". */
export function inCommon(reasons: Reason[]): string {
  const out: string[] = [];
  for (const r of reasons) {
    if (isWarning(r)) continue;
    if (r.code === "hobby") out.push(isOpaqueId(r.detail) ? "a hobby" : shortHobby(r.detail ?? ""));
    else if (r.code === "language") out.push(isOpaqueId(r.detail) ? "a language" : r.detail ?? "");
    else if (r.code === "germanWishMet") out.push("speaks German");
    else if (r.code === "preferredCountry") out.push("preferred country");
    else if (r.code === "sameProgram") out.push("study program");
    else if (r.code === "hobbyArea") out.push(`likes ${AREA_NAME[r.detail ?? ""] ?? r.detail}`);
  }
  // "same level" says little, so it stands only if there is nothing else.
  if (!out.length && reasons.some((r) => r.code === "sameLevel")) out.push("study level");
  const text = [...new Set(out)].join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const unmatchedText = (u: UnmatchedMentee["reason"]) =>
  u === "noCompatibleMentor" ? "No mentor in a fitting field" : "All fitting mentors are full";
export const unmatchedMentorText = (u: UnmatchedMentor["reason"]) =>
  u === "noCompatibleMentee" ? "No mentee in a fitting field" : "All fitting mentees already have a mentor";

export function blockerText(p: Pair): string {
  if (!p.blocker) return "";
  return p.blocker === "field"
    ? "Field does not fit (manual)"
    : p.blocker === "gender"
      ? "Gender wish not met (manual)"
      : p.blocker === "self"
        ? "Same person (manual)"
        : "Field missing (manual)";
}

export const fmtDate = (d: Date | null | undefined) =>
  d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

export const fullName = (p: Mentor | Mentee | undefined) => (p ? `${p.firstName} ${p.lastName}`.trim() : "");

/** Shared hobbies or languages as text. Language ids without a name are left out. */
export const shared = (p: Pair, code: Reason["code"]) =>
  p.reasons
    .filter((r) => r.code === code && !isOpaqueId(r.detail))
    .map((r) => (code === "hobby" ? shortHobby(r.detail ?? "") : r.detail))
    .join(", ");

export const fmtTime = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const fmtDateTime = (d: Date) => `${fmtDate(d)}, ${fmtTime(d)}`;
