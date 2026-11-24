/**
 * Reads the Confluence/ConfiForms Excel export (xlsx, xls, csv, html table)
 * and turns rows into Mentor / Mentee objects.
 */
import * as XLSX from "xlsx-js-style";
import {
  clean,
  fixMojibake,
  fold,
  isOpaqueId,
  normalizeCapacity,
  normalizeComment,
  normalizeCountry,
  normalizeDate,
  normalizeField,
  normalizeGender,
  normalizeHobbies,
  normalizeLanguages,
  normalizeLevel,
  normalizeYesNo,
} from "../engine/normalize";
import type { Field, Mentee, Mentor, Person } from "../engine/types";
import { autoMap, detectRole, normHeader, type Role } from "./columns";
export { autoMap };

export interface Sheet {
  fileName: string;
  headers: string[];
  rows: unknown[][];
  role: Role | null;
  mapping: Record<string, number>;
}

/** Reads the first sheet of a file. Finds the header row even below title rows. */
export function readSheet(fileName: string, data: ArrayBuffer): Sheet {
  const all = isText(fileName, data) ? readCsv(data) : readWorkbook(data);
  const headerIdx = findHeaderRow(all);
  const headers = (all[headerIdx] ?? []).map((h) => clean(h).replace(/^"+|"+$/g, ""));
  const rows = all.slice(headerIdx + 1).filter((r) => r.some((c) => clean(c) !== ""));
  const role = detectRole(headers, fileName);
  const sheet: Sheet = { fileName, headers, rows, role, mapping: {} };
  if (role) sheet.mapping = refineByContent(sheet, autoMap(headers, role));
  return sheet;
}

function readWorkbook(data: ArrayBuffer): unknown[][] {
  const wb = XLSX.read(data, { type: "array", cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "" });
}

/** CSV or text: true if the file name says so, or if the bytes are not a ZIP/OLE file. */
function isText(fileName: string, data: ArrayBuffer): boolean {
  if (/\.(csv|txt|tsv)$/i.test(fileName)) return true;
  const b = new Uint8Array(data.slice(0, 4));
  const zip = b[0] === 0x50 && b[1] === 0x4b;
  const ole = b[0] === 0xd0 && b[1] === 0xcf;
  const html = /^\s*</.test(new TextDecoder().decode(b));
  return !zip && !ole && !html && /\.(xls|xlsx)$/i.test(fileName) === false;
}

/** Decodes UTF-8 (with or without BOM); falls back to Windows-1252 (Excel "CSV" on Windows). */
function decode(data: ArrayBuffer): string {
  try {
    return fixMojibake(new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/^\uFEFF/, ""));
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}

/**
 * Small CSV parser: quotes, "" escapes, line breaks inside quotes, delimiter , ; or tab.
 * Also repairs files in which every line is wrapped in one extra pair of quotes.
 */
export function readCsv(data: ArrayBuffer | string): unknown[][] {
  const text = typeof data === "string" ? data : decode(data);
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const delim = [",", ";", "\t"].sort((a, b) => count(firstLine, b) - count(firstLine, a))[0];
  // Lines that were quoted as a whole (seen in BayernCollab exports) come out as one cell: parse them again.
  const rows = parseCsv(text, delim).map((r) =>
    r.length === 1 && count(r[0], delim) > 2 ? (parseCsv(r[0], delim)[0] ?? r) : r,
  );
  return rows.map((r) => r.map((c) => c.replace(/^"+|"+$/g, "").trim()));
}

const count = (s: string, ch: string) => s.split(ch).length - 1;

function parseCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cellText = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cellText += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cellText += ch;
    } else if (ch === '"' && cellText === "") quoted = true;
    else if (ch === delim) {
      row.push(cellText);
      cellText = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cellText);
      rows.push(row);
      row = [];
      cellText = "";
    } else cellText += ch;
  }
  if (cellText !== "" || row.length) {
    row.push(cellText);
    rows.push(row);
  }
  return rows;
}

/**
 * The export can contain two columns with the same name ("Student status at TUM"):
 * one holds the study program, the other the subject area. The values decide.
 */
export function refineByContent(sheet: Pick<Sheet, "headers" | "rows">, mapping: Record<string, number>): Record<string, number> {
  const out = { ...mapping };
  const values = (idx: number) => sheet.rows.map((r) => clean(r[idx])).filter(Boolean).slice(0, 200);
  const share = (idx: number, re: RegExp) => {
    const v = values(idx);
    return v.length ? v.filter((x) => re.test(x)).length / v.length : 0;
  };
  const candidates = sheet.headers
    .map((h, idx) => ({ h: normHeader(h), idx }))
    .filter((c) => /student status|study program|studiengang|subject area|affiliation|field of study/.test(c.h))
    .map((c) => c.idx);
  const pick = (key: string, re: RegExp, exclude?: number) => {
    let best = -1;
    let bestShare = 0.5;
    for (const idx of candidates) {
      const sh = share(idx, re);
      if (idx !== exclude && sh > bestShare) {
        best = idx;
        bestShare = sh;
      }
    }
    if (best < 0) return undefined;
    for (const k of Object.keys(out)) if (out[k] === best) delete out[k];
    out[key] = best;
    return best;
  };
  const program = pick("studyProgram", /^(bsc|msc|b\.sc|m\.sc|bachelor|master|exchange)/i);
  pick("subjectArea", /^(informatics|mathematics|electrical|computer science|math)/i, program);
  return out;
}

function findHeaderRow(all: unknown[][]): number {
  let best = 0;
  let bestHits = -1;
  for (let i = 0; i < Math.min(all.length, 15); i++) {
    const norm = all[i].map(normHeader);
    const hits = norm.filter((h) => /name|mail|gender|hobby|language|nationality|program|subject/.test(h)).length;
    if (hits > bestHits) {
      best = i;
      bestHits = hits;
    }
  }
  return best;
}

export interface ImportIssue {
  row: number; // 1-based row in the sheet (after the header)
  name: string;
  message: string;
}

export interface ImportResult<T extends Person> {
  people: T[];
  /** Groups of people with the same name but different emails (registered twice?). */
  sameName: { name: string; emails: string[] }[];
  /** Raw values of the program/subject columns that gave no field, with the number of people. */
  unknownFields: { key: string; label: string; count: number }[];
  /** All registration dates (for the date filter preview). */
  allDates: Date[];
  filteredByDate: number;
  duplicates: number;
  issues: ImportIssue[];
}

const cell = (row: unknown[], mapping: Record<string, number>, key: string): unknown =>
  key in mapping ? row[mapping[key]] : undefined;

/** Key of the raw program/subject values, for the user's manual field choice. */
export const fieldKey = (subject: unknown, program: unknown) => `${clean(subject)}|${clean(program)}`;

export function toPeople<R extends Role>(
  sheet: Sheet,
  role: R,
  since: Date | null,
  /** The user's choice for values that give no field (e.g. a code like "1"). */
  fieldValues: Record<string, Field | ""> = {},
  /** Emails that are always kept, also if older than `since` (people from earlier rounds). */
  keep: Set<string> = new Set(),
): ImportResult<R extends "mentor" ? Mentor : Mentee> {
  type P = R extends "mentor" ? Mentor : Mentee;
  const m = sheet.mapping;
  const issues: ImportIssue[] = [];
  const allDates: Date[] = [];
  let filteredByDate = 0;
  const byEmail = new Map<string, P>();
  let duplicates = 0;
  const unknown = new Map<string, { key: string; label: string; count: number }>();

  sheet.rows.forEach((row, i) => {
    const get = (k: string) => cell(row, m, k);
    const email = clean(get("email")).toLowerCase();
    const firstName = clean(get("firstName"));
    const lastName = clean(get("lastName"));
    const name = `${firstName} ${lastName}`.trim() || email || `Row ${i + 1}`;
    const registeredAt = normalizeDate(get("registeredAt"));
    if (registeredAt) allDates.push(registeredAt);
    if (since && registeredAt && registeredAt < since && !keep.has(clean(get("email")).toLowerCase())) {
      filteredByDate++;
      return;
    }
    if (!email || !email.includes("@")) {
      issues.push({ row: i + 1, name, message: "No valid email – row skipped" });
      return;
    }
    const studyProgram = clean(get("studyProgram"));
    const key = fieldKey(get("subjectArea"), studyProgram);
    const field = normalizeField(get("subjectArea"), studyProgram) ?? (fieldValues[key] || null);
    if (!normalizeField(get("subjectArea"), studyProgram)) {
      const label = [clean(get("subjectArea")), studyProgram].filter(Boolean).join(" / ") || "(empty)";
      const u = unknown.get(key) ?? { key, label, count: 0 };
      u.count++;
      unknown.set(key, u);
    }

    const base = {
      id: email,
      email,
      firstName,
      lastName,
      gender: normalizeGender(get("gender")),
      birthDate: normalizeDate(get("birthDate")),
      nationality: normalizeCountry(get("nationality")),
      field,
      studyProgram,
      level: normalizeLevel(studyProgram),
      languages: normalizeLanguages([get("language1"), get("language2"), get("language3")]),
      hobbies: normalizeHobbies([get("hobby1"), get("hobby2"), get("hobby3")]),
      comments: normalizeComment(get("comments")),
      registeredAt,
    };

    const person = (
      role === "mentor"
        ? {
            ...base,
            role: "mentor",
            germanSkills: normalizeYesNo(get("germanSkills")),
            capacity: normalizeCapacity(get("capacity")),
            preferredCountry: normalizeCountry(get("preferredCountry")),
            availableFrom: normalizeDate(get("availableFrom")),
          }
        : {
            ...base,
            role: "mentee",
            homeCountry: normalizeCountry(get("homeCountry")),
            homeUniversity: clean(get("homeUniversity")),
            wantsGermanSpeaker: normalizeYesNo(get("wantsGermanSpeaker")),
            wantsSameGender: normalizeYesNo(get("wantsSameGender")),
            arrivalDate: normalizeDate(get("arrivalDate")),
          }
    ) as P;

    // The same person registered twice: keep the newest registration.
    const prev = byEmail.get(email);
    if (prev) {
      duplicates++;
      const newer = !prev.registeredAt || !registeredAt || registeredAt >= prev.registeredAt;
      if (!newer) return;
    }
    byEmail.set(email, person);
  });

  const people = [...byEmail.values()];
  const byName = new Map<string, P[]>();
  for (const p of people) {
    const key = fold(`${p.firstName} ${p.lastName}`).replace(/\s+/g, " ");
    if (key.trim()) byName.set(key, [...(byName.get(key) ?? []), p]);
  }
  const sameName = [...byName.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ name: `${g[0].firstName} ${g[0].lastName}`, emails: g.map((x) => x.email) }));
  return { people, sameName, unknownFields: [...unknown.values()], allDates, filteredByDate, duplicates, issues };
}

/**
 * Language ids that most people give (very likely English). They say nothing about a good match.
 * Only for opaque ids: readable names are handled by the engine (English is ignored there).
 */
export function frequentLanguageIds(people: Person[], share = 0.6): string[] {
  if (!people.length) return [];
  const count = new Map<string, number>();
  for (const p of people) for (const l of p.languages) if (isOpaqueId(l)) count.set(l, (count.get(l) ?? 0) + 1);
  return [...count].filter(([, n]) => n / people.length > share).map(([l]) => l);
}

export const hasLanguageIds = (people: Person[]) => people.some((p) => p.languages.some(isOpaqueId));

/** Share of hobby entries that are ids instead of names. */
export const hobbyIdShare = (people: Person[]) => {
  const all = people.flatMap((p) => p.hobbies);
  return all.length ? all.filter(isOpaqueId).length / all.length : 0;
};

/**
 * Guesses the start of the current registration round:
 * the newest block of registrations without a gap of more than `gapDays`.
 */
export function guessRoundStart(dates: Date[], gapDays = 45): Date | null {
  if (!dates.length) return null;
  const sorted = [...dates].sort((a, b) => b.getTime() - a.getTime());
  let start = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (start.getTime() - sorted[i].getTime() > gapDays * 86400000) break;
    start = sorted[i];
  }
  return new Date(start.getFullYear(), start.getMonth(), start.getDate());
}

/** Registrations per month, for the preview chart. */
export function monthHistogram(dates: Date[]): { month: string; count: number; date: Date }[] {
  const map = new Map<string, number>();
  for (const d of dates) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count, date: new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1) }));
}
