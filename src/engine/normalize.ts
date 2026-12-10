/**
 * Turns raw form values into clean, comparable values.
 * All functions are tolerant: unknown input gives a neutral result, never an error.
 */
import type { Field, Gender, Level } from "./types";

const clean = (v: unknown): string =>
  v == null ? "" : String(v).replace(/\s+/g, " ").trim();

const fold = (v: unknown): string =>
  clean(v)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

// ---------------------------------------------------------------- field

export function normalizeField(subjectArea: unknown, studyProgram?: unknown): Field | null {
  const s = fold(subjectArea);
  if (s) {
    if (s.includes("electrical") || s.includes("ece") || s.includes("elektro")) return "ece";
    if (s.includes("math")) return "mathematics";
    if (s.includes("informati") || s.includes("computer")) return "informatics";
  }
  return fieldFromProgram(studyProgram);
}

/** Fallback if the subject area is empty: derive the field from the study program. */
export function fieldFromProgram(studyProgram: unknown): Field | null {
  const p = fold(studyProgram);
  if (!p) return null;
  if (p.includes("electrical") || p.includes("microelectronic")) return "ece";
  if (p.includes("math")) return "mathematics";
  if (
    /informati|software|data engineering|robotics|computational|biomedical computing|bioinformatics|information systems/.test(p)
  )
    return "informatics";
  return null;
}

export const FIELD_LABEL: Record<Field, string> = {
  informatics: "Informatics",
  mathematics: "Mathematics",
  ece: "Electrical and Computer Engineering",
};

/** Program name per field (used in emails). */
export const FIELD_PROGRAM: Record<Field, string> = {
  informatics: "MINGA Mentoring Program",
  mathematics: "Buddy Program",
  ece: "MIX Mentoring Program",
};

export function normalizeLevel(studyProgram: unknown): Level {
  const p = fold(studyProgram);
  if (p.startsWith("bsc") || p.includes("bachelor")) return "bsc";
  if (p.startsWith("msc") || p.includes("master")) return "msc";
  if (p.includes("exchange")) return "exchange";
  return "unknown";
}

// ---------------------------------------------------------------- gender / yes-no

export function normalizeGender(v: unknown): Gender {
  const s = fold(v);
  if (!s) return "unknown";
  if (s.startsWith("f") || s.startsWith("w") || s.includes("weib")) return "female";
  if (s.startsWith("m")) return "male";
  if (s.includes("inter") || s.includes("div")) return "diverse";
  return "unknown";
}

/** "yes", "ja", "true", "x", "1", "yes, I prefer ..." -> true. */
export function normalizeYesNo(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  const s = fold(v);
  if (!s) return false;
  if (s.startsWith("no") || s.startsWith("nein") || s === "false" || s === "0") return false;
  return s.startsWith("y") || s.startsWith("ja") || s === "true" || s === "x" || s === "1" || s === "✓";
}

export function normalizeCapacity(v: unknown): number {
  const n = parseInt(clean(v), 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, 3);
}

// ---------------------------------------------------------------- dates

/**
 * Accepts Date, Excel serial numbers, epoch milliseconds (ConfiForms stores dates like this)
 * and common text formats (2026-09-15, 15.09.2026, 15/09/2026, "Sep 15, 2026").
 */
export function normalizeDate(v: unknown): Date | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === "number") {
    if (Number.isInteger(v) && v >= 1900 && v <= 2100) return new Date(v, 0, 1); // a year ("Year of birth")
    if (v > 1e11) return new Date(v); // epoch ms
    if (v > 1e9) return new Date(v * 1000); // epoch s
    if (v > 10000 && v < 80000) return excelSerialToDate(v);
    return null;
  }
  const s = fixMojibake(clean(v));
  if (/^(19|20)\d\d$/.test(s)) return new Date(Number(s), 0, 1);
  if (/^\d{11,14}$/.test(s)) return new Date(Number(s));
  // "16. November 1999", "05. April 2018 21:41", "20 Dec 2017", "December 20, 2017"
  let mm = s.match(/^(\d{1,2})\.?\s*([A-Za-zÄÖÜäöü]{3,})\.?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/);
  if (mm && monthIndex(mm[2]) >= 0) return validDate(Number(mm[3]), monthIndex(mm[2]), Number(mm[1]), mm[4], mm[5]);
  mm = s.match(/^([A-Za-zÄÖÜäöü]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (mm && monthIndex(mm[1]) >= 0) return validDate(Number(mm[3]), monthIndex(mm[1]), Number(mm[2]));
  let m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return validDate(y, Number(m[2]) - 1, Number(m[1]), m[4], m[5], m[6]);
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return validDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]), m[4], m[5], m[6]);
  const t = Date.parse(s);
  return isNaN(t) ? null : new Date(t);
}

const MONTHS = ["jan", "feb", "mar", "apr", "ma", "jun", "jul", "aug", "sep", "o", "nov", "de"];
/** German and English month names and abbreviations -> 0..11, else -1. */
function monthIndex(name: string): number {
  const n = fold(name).replace(/ae/g, "a");
  if (n.startsWith("mai") || n.startsWith("may")) return 4;
  if (n.startsWith("okt") || n.startsWith("oct")) return 9;
  if (n.startsWith("dez") || n.startsWith("dec")) return 11;
  if (n.startsWith("mar") || /^m.{1,3}rz/.test(n)) return 2; // März/Maerz/March, also "M√§rz" (broken encoding)
  const i = MONTHS.findIndex((m) => m.length === 3 && n.startsWith(m));
  return i;
}

function validDate(y: number, mo: number, d: number, h?: string, mi?: string, se?: string): Date | null {
  const date = new Date(y, mo, d, Number(h ?? 0), Number(mi ?? 0), Number(se ?? 0));
  return date.getMonth() === mo && date.getDate() === d ? date : null;
}

export function excelSerialToDate(serial: number): Date {
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  const utc = new Date(ms);
  // Excel dates carry no timezone: read the UTC parts as local time.
  return new Date(
    utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(),
    utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds(),
  );
}

// ---------------------------------------------------------------- countries

/**
 * The Confluence country list has historic and duplicate entries
 * (England, Holland, Persia, "Main article: Names of the United States", ...).
 * They are mapped to one name per country, so that comparisons work.
 */
const COUNTRY_ALIASES: Record<string, string> = {
  england: "United Kingdom",
  scotland: "United Kingdom",
  wales: "United Kingdom",
  "united kingdom of great britain and northern ireland": "United Kingdom",
  uk: "United Kingdom",
  "great britain": "United Kingdom",
  holland: "Netherlands",
  niederlande: "Netherlands",
  persia: "Iran",
  "main article: names of the united states": "United States",
  "united states of america (usa)": "United States",
  "united states of america": "United States",
  usa: "United States",
  us: "United States",
  "lower austria": "Austria",
  "principality of monaco": "Monaco",
  burma: "Myanmar",
  "taiwan (officially republic of china)": "Taiwan",
  yugosalavia: "Yugoslavia",
  "ivory coast (cote ?ivoire)": "Ivory Coast",
  "ivory coast (cote d'ivoire)": "Ivory Coast",
  deutschland: "Germany",
  osterreich: "Austria",
  schweiz: "Switzerland",
  frankreich: "France",
  italien: "Italy",
  spanien: "Spain",
  "people's republic of china": "China",
  "south korea": "South Korea",
  korea: "South Korea",
  turkiye: "Turkey",
  turkei: "Turkey",
};

export function normalizeCountry(v: unknown): string {
  const s = clean(v);
  if (!s) return "";
  return COUNTRY_ALIASES[fold(s)] ?? s;
}

// ---------------------------------------------------------------- languages

const LANGUAGE_ALIASES: Record<string, string> = {
  deutsch: "German", german: "German", de: "German", allemand: "German", aleman: "German",
  englisch: "English", english: "English", en: "English", ingles: "English",
  spanisch: "Spanish", spanish: "Spanish", espanol: "Spanish", castellano: "Spanish", es: "Spanish",
  franzosisch: "French", french: "French", francais: "French", fr: "French",
  italienisch: "Italian", italian: "Italian", italiano: "Italian", it: "Italian",
  portugiesisch: "Portuguese", portuguese: "Portuguese", portugues: "Portuguese", pt: "Portuguese",
  chinesisch: "Chinese", chinese: "Chinese", "chinese (mandarin)": "Chinese", mandarin: "Chinese", "mandarin chinese": "Chinese", 中文: "Chinese", 普通话: "Chinese", zh: "Chinese",
  kantonesisch: "Cantonese", cantonese: "Cantonese",
  japanisch: "Japanese", japanese: "Japanese", 日本語: "Japanese", ja: "Japanese",
  koreanisch: "Korean", korean: "Korean", 한국어: "Korean", ko: "Korean",
  russisch: "Russian", russian: "Russian", русский: "Russian", ru: "Russian",
  turkisch: "Turkish", turkish: "Turkish", turkce: "Turkish", tr: "Turkish",
  arabisch: "Arabic", arabic: "Arabic", ar: "Arabic",
  hindi: "Hindi", hi: "Hindi",
  polnisch: "Polish", polish: "Polish", polski: "Polish", pl: "Polish",
  niederlandisch: "Dutch", hollandisch: "Dutch", dutch: "Dutch", nederlands: "Dutch", nl: "Dutch",
  griechisch: "Greek", greek: "Greek",
  schwedisch: "Swedish", swedish: "Swedish", svenska: "Swedish",
  norwegisch: "Norwegian", norwegian: "Norwegian",
  danisch: "Danish", danish: "Danish",
  finnisch: "Finnish", finnish: "Finnish",
  tschechisch: "Czech", czech: "Czech",
  ungarisch: "Hungarian", hungarian: "Hungarian",
  rumanisch: "Romanian", romanian: "Romanian",
  ukrainisch: "Ukrainian", ukrainian: "Ukrainian",
  persisch: "Persian", persian: "Persian", farsi: "Persian",
  vietnamesisch: "Vietnamese", vietnamese: "Vietnamese",
  indonesisch: "Indonesian", indonesian: "Indonesian", "bahasa indonesia": "Indonesian",
  thailandisch: "Thai", thai: "Thai",
  hebraisch: "Hebrew", hebrew: "Hebrew",
  kroatisch: "Croatian", croatian: "Croatian",
  serbisch: "Serbian", serbian: "Serbian",
  bulgarisch: "Bulgarian", bulgarian: "Bulgarian",
  katalanisch: "Catalan", catalan: "Catalan", catala: "Catalan",
  bengali: "Bengali", bangla: "Bengali",
  urdu: "Urdu", tamil: "Tamil", telugu: "Telugu", marathi: "Marathi",
  malayalam: "Malayalam", kannada: "Kannada", gujarati: "Gujarati", punjabi: "Punjabi",
  bayerisch: "Bavarian", bavarian: "Bavarian", boarisch: "Bavarian",
};

/**
 * ConfiForms exports some dropdown fields (e.g. the languages) as internal record ids
 * such as "2ef88230-f3c2-4eea-8341-31965882ce84". Such ids can still be compared,
 * but they have no readable name.
 */
export const isOpaqueId = (v: unknown): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean(v));

export function normalizeLanguage(v: unknown): string {
  if (isOpaqueId(v)) return clean(v).toLowerCase();
  const s = clean(v)
    .replace(/\(.*?\)/g, "") // "Spanish (native)" -> "Spanish"
    .replace(/[-–:,]\s*(native|fluent|basic|c1|c2|b1|b2|a1|a2|muttersprache).*$/i, "")
    .trim();
  // "Other" from a dropdown says nothing: two people with "Other" do not share a language.
  if (!s || /^(-|none|keine|n\/a|na|other|others|andere|sonstige)$/i.test(s)) return "";
  const key = fold(s);
  if (LANGUAGE_ALIASES[key]) return LANGUAGE_ALIASES[key];
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/** Normalizes a list and removes empty entries and duplicates; keeps the order. */
export function normalizeLanguages(values: unknown[]): string[] {
  const out: string[] = [];
  for (const v of values) {
    // A single cell can hold "Spanish, French".
    for (const part of clean(v).split(/[,;/]| and | und /)) {
      const l = normalizeLanguage(part);
      if (l && !out.includes(l)) out.push(l);
    }
  }
  return out;
}

// ---------------------------------------------------------------- hobbies

/**
 * The hobbies of the registration form, by interest area (src/io/formSpec.ts builds its list from this).
 * Two different hobbies from the same area still give a few points ("both like sports").
 */
export const HOBBY_GROUPS: [string, string[]][] = [
  ["Sports", [
    "athletics / gymnastics / calisthenics", "badminton / tennis / table tennis / squash", "cricket / handball / hockey / rugby", "dancing",
    "fitness / gym / bodybuilding / crossfit", "football / soccer", "martial arts", "running / jogging", "skating / skateboarding / ice skating",
    "swimming / water sports", "volleyball / beach volleyball / basketball", "watching sports", "yoga / meditation", "other sports",
  ]],
  ["Outdoors", [
    "adventure sports / rafting / paintball / paragliding", "climbing / bouldering", "cycling / mountain biking",
    "hiking / trekking / backpacking / mountaineering / camping", "nature / picnics / botanics", "skiing / snowboarding / winter sports",
  ]],
  ["Culture", [
    "astronomy", "cinema / movies / series", "classical concerts / jazz / opera", "listening to music / concerts",
    "museums / history / art / architecture", "reading / poetry", "theater / drama / acting",
  ]],
  ["Creative", [
    "knitting / crochet / fashion / sewing / crafts / DIY", "painting / sketching / drawing / calligraphy", "photography",
    "playing an instrument / making music / playing in a band", "singing / choir", "writing / blogging",
  ]],
  ["Games", ["board games / chess / card games", "collecting / numismatics / philately", "comics / anime / manga", "computer / video games", "role playing"]],
  ["Social", [
    "cooking / baking / food", "learning languages / cultures / TalkTUM Language Café", "partying / going out / clubbing / nightlife / bars",
    "politics / philosophy / debating", "travelling / tourism / sightseeing / city trips", "volunteering",
  ]],
];
const HOBBY_AREA_OF = new Map(HOBBY_GROUPS.flatMap(([area, list]) => list.map((h) => [fold(h), area.toLowerCase()] as [string, string])));

/**
 * Coarse interest areas of older lists. Two different hobbies from the same area
 * still give a few points ("both like sports").
 */
const HOBBY_AREAS: [RegExp, string][] = [
  [/hiking|adventure|nature|picnic|ski|snowboard|winter sport|climbing|boulder|cycling|biking/, "outdoors"],
  [/athletics|badminton|tennis|fitness|gym|football|soccer|martial|other sports|running|jogging|swimming|water sport|volleyball|basketball|watching sports|dancing|yoga|cricket|handball|hockey|rugby|skating/, "sports"],
  [/classical|jazz|opera|museum|history|\bart\b|theater|theatre|drama|cinema|movie|series|listening to music|concert|reading|poetry|astronomy/, "culture"],
  [/painting|sketch|drawing|calligraph|knitting|crochet|fashion|sewing|craft|diy|origami|photograph|instrument|singing|choir|composing|writing|blog/, "creative"],
  [/board game|chess|card game|computer|video game|comic|anime|manga|role playing|collecting/, "games"],
  [/party|going out|clubbing|nightlife|bars|travel|tourism|sightseeing|languages|cultures|intercultural|volunteer|politics|philosophy|debat|cooking|baking|food/, "social"],
];

export function hobbyKey(h: unknown): string {
  return fold(h);
}

export function hobbyArea(h: unknown): string | null {
  const s = fold(h);
  if (!s) return null;
  const known = HOBBY_AREA_OF.get(s);
  if (known) return known;
  for (const [re, area] of HOBBY_AREAS) if (re.test(s)) return area;
  return null;
}

export function normalizeHobbies(values: unknown[]): string[] {
  const out: string[] = [];
  for (const v of values) {
    const h = clean(v);
    if (h && !out.some((o) => hobbyKey(o) === hobbyKey(h))) out.push(h);
  }
  return out;
}

/**
 * ConfiForms puts "03. November 2017 10:02 Anonymous" in front of comment fields. Remove it.
 */
export function normalizeComment(v: unknown): string {
  return clean(v)
    .replace(/^\d{1,2}\.?\s*[A-Za-zÄÖÜäöü]+\.?\s+\d{4},?\s+\d{1,2}:\d{2}\s+(Anonymous\s+)?/, "")
    .trim();
}

/**
 * Repairs text that was saved as UTF-8 and read with the wrong code page:
 * "M√§rz" (Mac Roman) or "MÃ¤rz" (Windows-1252) -> "März".
 */
const MAC_ROMAN: Record<string, string> = {
  "√§": "ä", "√∂": "ö", "√º": "ü", "√Ñ": "Ä", "√ñ": "Ö", "√ú": "Ü", "√ü": "ß",
  "√©": "é", "√®": "è", "√°": "á", "√†": "à", "√≠": "í", "√≥": "ó", "√≤": "ò", "√∫": "ú",
  "√±": "ñ", "√ß": "ç", "√£": "ã", "√µ": "õ", "√¢": "â", "√™": "ê", "√¥": "ô", "√´": "ë", "√Ø": "ï",
};
export function fixMojibake(text: string): string {
  let t = text;
  if (t.includes("√")) t = t.replace(/√./g, (m) => MAC_ROMAN[m] ?? m);
  if (/Ã[\u0080-\u00ff]/.test(t)) {
    try {
      const bytes = Uint8Array.from(t, (c) => c.charCodeAt(0) & 0xff);
      const fixed = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (!/[\u0100-\uffff]/.test(t)) t = fixed; // only if the text was pure Latin-1
    } catch {
      /* not mojibake */
    }
  }
  return t;
}

export { clean, fold };
