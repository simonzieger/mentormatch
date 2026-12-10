/**
 * Which Excel column holds which value.
 * The Confluence export can use labels ("Family Name *") or internal field
 * names ("familyname"). The aliases cover both; the user can correct the
 * mapping in the UI.
 */
import { fold } from "../engine/normalize";

export type Role = "mentor" | "mentee";

export interface ColumnDef {
  key: string;
  label: string; // label for the UI
  aliases: string[];
  roles: Role[];
  required?: boolean;
}

const both: Role[] = ["mentor", "mentee"];

export const COLUMNS: ColumnDef[] = [
  { key: "firstName", label: "First name", aliases: ["first name(s)", "first name", "firstname", "vorname", "given name"], roles: both, required: true },
  { key: "lastName", label: "Last name", aliases: ["family name", "familyname", "last name", "lastname", "surname", "nachname"], roles: both, required: true },
  { key: "email", label: "Email", aliases: ["email", "e-mail", "mail", "email address"], roles: both, required: true },
  { key: "gender", label: "Gender", aliases: ["gender", "geschlecht", "sex"], roles: both },
  { key: "birthDate", label: "Birth date", aliases: ["birth date", "birthdate", "date of birth", "birthday", "geburtsdatum", "year of birth", "birth year", "birthyear"], roles: both },
  { key: "semester", label: "Semester", aliases: ["semester", "registration for semester"], roles: both },
  { key: "level", label: "Level (Bachelor/Master/Exchange)", aliases: ["level", "study level", "degree"], roles: both },
  { key: "nationality", label: "Nationality", aliases: ["nationality", "nationalitat", "citizenship"], roles: both },
  { key: "studyProgram", label: "Study program", aliases: ["tum study program", "study program", "studyprogram", "studiengang", "student status at tum", "student status", "program"], roles: both },
  { key: "subjectArea", label: "Subject area", aliases: ["subject area affiliation", "subject area", "subjectarea", "affiliation", "fachrichtung", "field of study", "student status at tum"], roles: both }, // the new form derives it from the study program
  { key: "language1", label: "Language 1", aliases: ["language 1", "language1", "lang1", "sprache 1"], roles: both },
  { key: "language2", label: "Language 2", aliases: ["language 2", "language2", "lang2", "sprache 2"], roles: both },
  { key: "language3", label: "Language 3", aliases: ["language 3", "language3", "lang3", "sprache 3"], roles: both },
  { key: "hobby1", label: "Hobby 1", aliases: ["hobby 1", "hobby1"], roles: both },
  { key: "hobby2", label: "Hobby 2", aliases: ["hobby 2", "hobby2"], roles: both },
  { key: "hobby3", label: "Hobby 3", aliases: ["hobby 3", "hobby3"], roles: both },
  { key: "comments", label: "Comment", aliases: ["additional comments", "additional information", "comments", "comment", "kommentar"], roles: both },
  { key: "registeredAt", label: "Registered on", aliases: ["date created", "created timestamp", "created date", "created at", "creation date", "created", "erstellt", "submitted", "timestamp", "registered"], roles: both },
  // mentor only
  { key: "germanSkills", label: "German skills", aliases: ["german skills", "germanskills", "deutschkenntnisse", "do you speak german"], roles: ["mentor"] },
  { key: "preferredCountry", label: "Preferred mentee country", aliases: ["preferred mentee country", "preferred country", "preferredcountry", "mentee country", "country"], roles: ["mentor"] },
  { key: "capacity", label: "Capacity (number of mentees)", aliases: ["your capacities of mentoring support - number of mentees", "mentoring capacities", "number of mentees", "how many mentees", "capacities", "capacity", "kapazitat"], roles: ["mentor"] },
  { key: "availableFrom", label: "Available from", aliases: ["availability", "available from", "available", "verfugbar ab", "in munich from"], roles: ["mentor"] },
  // mentee only
  { key: "homeCountry", label: "Country of home university", aliases: ["country of home university", "home country", "homecountry", "country"], roles: ["mentee"] },
  { key: "homeUniversity", label: "Home university", aliases: ["home university", "homeuniversity", "home uni"], roles: ["mentee"] },
  { key: "wantsGermanSpeaker", label: "Wish: German-speaking mentor", aliases: ["would you prefer a german-speaking mentor", "german speaking mentor preference", "german-speaking mentor", "german speaking mentor", "wants german speaker", "germanspeaking", "prefer german"], roles: ["mentee"] },
  { key: "wantsSameGender", label: "Wish: same gender", aliases: ["would you prefer a mentor of your gender", "mentor of your gender", "match of your gender", "gender match", "same gender", "samegender", "wants same gender", "gender preference"], roles: both },
  { key: "arrivalDate", label: "Arrival date", aliases: ["arrival date", "arrivaldate", "arrival", "ankunft", "availability"], roles: ["mentee"] },
];

export const columnsFor = (role: Role) => COLUMNS.filter((c) => c.roles.includes(role));

/** "Family Name *" -> "family name" */
export const normHeader = (h: unknown) =>
  fold(h).replace(/[*?:]/g, " ").replace(/[^a-z0-9äöüß\- ]+/g, " ").replace(/\s+/g, " ").trim();

const compact = (s: string) => s.replace(/[\s\-_]/g, "");

function matchScore(header: string, alias: string): number {
  if (!header) return 0;
  if (header === alias || compact(header) === compact(alias)) return 1000 + alias.length;
  if (header.startsWith(alias + " ") || header.includes(" " + alias + " ") || header.endsWith(" " + alias)) return 500 + alias.length;
  if (header.includes(alias)) return 200 + alias.length;
  return 0;
}

/** Maps column keys to header indexes. Strongest matches are taken first. */
export function autoMap(headers: string[], role: Role): Record<string, number> {
  const norm = headers.map(normHeader);
  const candidates: { key: string; idx: number; score: number }[] = [];
  for (const col of columnsFor(role)) {
    norm.forEach((h, idx) => {
      // Ties go to the earlier alias: the one-form export has both "Availability" (mentors) and
      // "Arrival date" (mentees), and "availability" is only a fallback alias of the arrival date.
      const score = Math.max(...col.aliases.map((a, i) => (matchScore(h, a) > 0 ? matchScore(h, a) - i / 100 : 0)));
      if (score > 0) candidates.push({ key: col.key, idx, score });
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const map: Record<string, number> = {};
  const usedIdx = new Set<number>();
  for (const c of candidates) {
    if (c.key in map || usedIdx.has(c.idx)) continue;
    map[c.key] = c.idx;
    usedIdx.add(c.idx);
  }
  return map;
}

/** Guesses whether a sheet holds mentors or mentees. */
export function detectRole(headers: string[], fileName = ""): Role | null {
  const h = headers.map(normHeader).join(" | ");
  const f = fold(fileName);
  let mentee = 0;
  let mentor = 0;
  // Only fields that exist in ONE of the two forms count.
  if (/home university|country of home|arrival/.test(h)) mentee += 2;
  if (/capacit|number of mentees|german skills|preferred mentee country/.test(h)) mentor += 2;
  if (/mentees?\d{4}confirmation/.test(h)) mentee += 2;
  if (/mentors?\d{4}confirmation/.test(h)) mentor += 2;
  if (f.includes("mentee")) mentee += 3;
  else if (f.includes("mentor")) mentor += 3;
  if (mentee === mentor) return null;
  return mentee > mentor ? "mentee" : "mentor";
}

/** Header text plus occurrence ("Student status at TUM#2"), so that saved choices survive duplicate names. */
export function headerId(headers: string[], idx: number): string {
  const h = headers[idx];
  const n = headers.slice(0, idx + 1).filter((x) => x === h).length;
  return `${h}#${n}`;
}
export function indexOfHeaderId(headers: string[], id: string): number {
  return headers.findIndex((_, i) => headerId(headers, i) === id);
}
