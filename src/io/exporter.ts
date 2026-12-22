/** Builds the result workbook (styled .xlsx). */
import * as XLSX from "xlsx-js-style";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { FIELD_PROGRAM } from "../engine/normalize";
import type { MatchConfig, Mentee, Mentor, Pair, UnmatchedMentee, UnmatchedMentor } from "../engine/types";
import { blockerText, fieldName, fullName, isWarning, reasonText, shared, unmatchedMentorText, unmatchedText } from "./format";
import { ROUNDS_SHEET, STATUS_SHEET, lastMailText, roundLabel, stateKey, stateRows, type MatchState } from "./rounds";
import { pairKey } from "../engine/match";

export interface ExportInput {
  mentors: Mentor[];
  mentees: Mentee[];
  pairs: Pair[];
  unmatchedMentees: UnmatchedMentee[];
  unmatchedMentors: UnmatchedMentor[];
  config: MatchConfig;
  since: Date | null;
  /** The memory after this round (Status + Runden sheets). */
  state: MatchState;
  /** Round of first registration per person id. */
  firstRound: Record<string, number>;
}

type Row = (string | number | Date | null)[];

const HEAD_STYLE = {
  font: { bold: true, color: { rgb: "FFFFFF" } },
  fill: { fgColor: { rgb: "1F4E79" } },
  alignment: { vertical: "center", wrapText: true },
  border: { bottom: { style: "thin", color: { rgb: "999999" } } },
};
const WARN_STYLE = { fill: { fgColor: { rgb: "FCE4D6" } } };

function sheet(header: string[], rows: Row[], widths: number[], warnRows: Set<number> = new Set()) {
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows], { cellDates: true, dateNF: "dd\\.mm\\.yyyy" });
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
  for (let c = range.s.c; c <= range.e.c; c++) {
    const head = ws[XLSX.utils.encode_cell({ r: 0, c })];
    if (head) head.s = HEAD_STYLE;
    for (let r = 1; r <= range.e.r; r++) {
      const cellRef = ws[XLSX.utils.encode_cell({ r, c })];
      if (!cellRef) continue;
      if (cellRef.t === "d") cellRef.z = "dd\\.mm\\.yyyy";
      cellRef.s = { alignment: { vertical: "top", wrapText: true }, ...(warnRows.has(r - 1) ? WARN_STYLE : {}) };
    }
  }
  ws["!cols"] = widths.map((wch) => ({ wch }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: range.e.r, c: range.e.c } }) };
  return ws;
}

export function buildWorkbook(input: ExportInput): XLSX.WorkBook {
  const mentorById = new Map(input.mentors.map((m) => [m.id, m]));
  const menteeById = new Map(input.mentees.map((m) => [m.id, m]));
  const load = new Map<string, number>();
  for (const p of input.pairs) load.set(p.mentorId, (load.get(p.mentorId) ?? 0) + 1);

  const round = input.state.rounds[input.state.rounds.length - 1].index;
  const pairSince = new Map(input.state.pairs.map((p) => [pairKey(p.mentorEmail, p.menteeEmail), p.since]));
  const registered = (id: string) => roundLabel(input.firstRound[id] ?? round);

  // ---- Matches
  const warn = new Set<number>();
  const matchRows: Row[] = input.pairs.map((p, i) => {
    const mr = mentorById.get(p.mentorId)!;
    const me = menteeById.get(p.menteeId)!;
    const notes = [blockerText(p), ...p.reasons.filter(isWarning).map(reasonText)].filter(Boolean);
    if (notes.length) warn.add(i);
    const since = pairSince.get(pairKey(p.mentorId, p.menteeId)) ?? round;
    return [
      roundLabel(since),
      since === round ? "yes" : "",
      me.field ? FIELD_PROGRAM[me.field] : "",
      mr.firstName, mr.lastName, mr.email, fieldName(mr.field), mr.studyProgram,
      me.firstName, me.lastName, me.email, fieldName(me.field), me.studyProgram, me.nationality, me.homeUniversity,
      me.arrivalDate, mr.availableFrom,
      p.score,
      shared(p, "hobby"), shared(p, "language"),
      notes.join("; "),
      `${load.get(mr.id)} of ${mr.capacity}`,
      // Pairs from earlier rounds are locked by the app, not by hand.
      p.locked && since === round ? "yes" : "",
    ];
  });
  const matches = sheet(
    ["Pair since", "New in this round", "Program", "Mentor first name", "Mentor last name", "Mentor email", "Mentor field", "Mentor study program",
      "Mentee first name", "Mentee last name", "Mentee email", "Mentee field", "Mentee study program", "Mentee nationality", "Mentee home university",
      "Mentee arrival", "Mentor available from", "Score", "Shared hobbies", "Shared languages", "Notes", "Mentees of this mentor", "Chosen by hand"],
    matchRows,
    [13, 9, 22, 14, 16, 28, 12, 26, 14, 16, 28, 12, 26, 14, 24, 12, 12, 7, 26, 18, 36, 10, 9],
    warn,
  );

  const lastMail = (role: "mentor" | "mentee", email: string) => lastMailText(input.state.people.get(stateKey(role, email)));

  // ---- People without a partner: both sides the same way (either side can be the larger one)
  const menteesOpen = sheet(
    ["First name", "Last name", "Email", "Registered in", "Field", "Study program", "Nationality", "Arrival", "Reason", "Last mail"],
    input.unmatchedMentees.map((u) => {
      const m = menteeById.get(u.id)!;
      return [m.firstName, m.lastName, m.email, registered(m.id), fieldName(m.field), m.studyProgram, m.nationality, m.arrivalDate, unmatchedText(u.reason), lastMail("mentee", m.email)];
    }),
    [14, 16, 30, 14, 12, 28, 16, 12, 36, 22],
  );
  const mentorsOpen = sheet(
    ["First name", "Last name", "Email", "Registered in", "Field", "Study program", "Places", "Available from", "Reason", "Last mail"],
    input.unmatchedMentors.map((u) => {
      const m = mentorById.get(u.id)!;
      return [m.firstName, m.lastName, m.email, registered(m.id), fieldName(m.field), m.studyProgram, m.capacity, m.availableFrom, unmatchedMentorText(u.reason), lastMail("mentor", m.email)];
    }),
    [14, 16, 30, 14, 12, 28, 8, 12, 36, 22],
  );

  // ---- Mentor places: who has room for late registrations (free places first)
  const mentorRows: Row[] = input.mentors
    .map((m) => {
      const names = input.pairs.filter((p) => p.mentorId === m.id).map((p) => fullName(menteeById.get(p.menteeId)));
      return { m, names, free: Math.max(0, m.capacity - names.length) };
    })
    .sort((a, b) => b.free - a.free)
    .map(({ m, names, free }) => [m.firstName, m.lastName, m.email, registered(m.id), fieldName(m.field), m.studyProgram, m.capacity, names.length, free, names.join(", ")]);
  const mentorSheet = sheet(
    ["First name", "Last name", "Email", "Registered in", "Field", "Study program", "Places", "Used", "Free", "Mentees"],
    mentorRows,
    [14, 16, 30, 14, 12, 28, 8, 8, 8, 50],
  );

  // ---- Settings (documents how this result was made)
  const w = input.config.weights;
  const settings = sheet(
    ["Setting", "Value"],
    [
      ["Round", roundLabel(round)],
      ["Created on", new Date()],
      ["Registrations from", input.since ?? "all"],
      ["Math↔Informatics allowed", input.config.crossFieldPairs.length ? "yes, only if necessary" : "no"],
      ["If necessary, first", input.config.fallbackOrder === "secondMenteeFirst" ? "2nd mentee, then other field" : "other field, then 2nd mentee"],
      ["Same gender as a hard rule", input.config.sameGenderHard ? "yes" : "no"],
      ["Max. mentees per mentor", input.config.maxMenteesPerMentor ?? "as given by the mentor"],
      ...Object.entries(w).map(([k, v]) => [`Weight ${k}`, v] as Row),
      ["Mentees (total)", input.mentees.length],
      ["Mentors (total)", input.mentors.length],
      ["Matches", input.pairs.length],
      ["Mentees without match", input.unmatchedMentees.length],
      ["Mentors without match", input.unmatchedMentors.length],
    ],
    [36, 24],
  );

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, matches, "Matches");
  XLSX.utils.book_append_sheet(wb, menteesOpen, "Mentees without match");
  XLSX.utils.book_append_sheet(wb, mentorsOpen, "Mentors without match");
  XLSX.utils.book_append_sheet(wb, mentorSheet, "Mentor places");
  const st = stateRows(input.state);
  XLSX.utils.book_append_sheet(wb, sheet(st.statusHeaders, st.status as Row[], [30, 9, 14, 16, 12, 14, 13, 40, 13, 18, 14, 14]), STATUS_SHEET);
  XLSX.utils.book_append_sheet(wb, sheet(st.roundHeaders, st.rounds as Row[], [14, 12, 15, 22, 13, 14, 12, 11]), ROUNDS_SHEET);
  XLSX.utils.book_append_sheet(wb, settings, "Settings");
  return wb;
}

export function workbookBytes(wb: XLSX.WorkBook): Uint8Array {
  return freezeHeaderRows(new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx", cellStyles: true }) as ArrayBuffer));
}

/**
 * The header row of every sheet stays visible while scrolling. The library cannot write frozen panes,
 * so the sheet views are set in the finished file (an .xlsx is a ZIP of XML files).
 */
function freezeHeaderRows(bytes: Uint8Array): Uint8Array {
  const files = unzipSync(bytes);
  const frozen =
    '<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView>';
  for (const name of Object.keys(files)) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) continue;
    const xml = strFromU8(files[name]);
    if (xml.includes('<sheetView workbookViewId="0"/>')) files[name] = strToU8(xml.replace('<sheetView workbookViewId="0"/>', frozen));
  }
  return zipSync(files);
}
