import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import * as XLSX from "xlsx-js-style";
import { makePair, pairKey, resolveConfig } from "../engine/match";
import { DEFAULT_CONFIG, type Field, type MatchConfig, type Mentee, type Mentor, type Pair } from "../engine/types";
import { unmatchedWithReasons } from "../io/openReasons";
import { autoMap, headerId, indexOfHeaderId, type Role } from "../io/columns";
import { DEFAULT_MAIL_SETTINGS, customTemplates, semesterFromArrivals, suggestSemester, type MailSettings } from "../io/email";
import { buildWorkbook, workbookBytes } from "../io/exporter";
import { frequentLanguageIds, guessRoundStart, readSheet, refineByContent, semestersIn, splitByRole, toPeople, type Sheet } from "../io/importer";
import { makeFormSample } from "../io/sample";
import {
  emailChangeCandidates,
  fixedKeys,
  matchRound,
  nextState,
  planMails,
  prepareRound,
  readState,
  renameInState,
  roundLabel,
  roundSlug,
  type MatchState,
} from "../io/rounds";
import { BroadcastStep } from "./BroadcastStep";
import { CertificateStep, type StoredImage } from "./CertificateStep";
import { DEFAULT_CERTIFICATE_SETTINGS, type CertificateSettings } from "../io/certificate";
import type { SignKey, SignKeyInfo } from "../io/sign";
import { recipientsFromState } from "../io/broadcast";
import { fmtDateTime } from "../io/format";
import { ExportStep } from "./ExportStep";
import { applyMenteeChange, planMenteeChange } from "../io/manual";
import { Guide } from "./Guide";
import { ImportStep } from "./ImportStep";
import { Icon } from "./icons";
import { Confirm, Menu, Note } from "./kit";
import { pairsNeedingLook } from "../io/attention";
import { MatchStep } from "./MatchStep";
import { StartScreen } from "./StartScreen";
import { taskOf } from "./tasks";
import { cls, download, isMemoryOnly, loadJson, nowTime, saveJson, today, usePersistent, type RoundMode } from "./util";

type Step = 1 | 2 | 3 | 4 | 5;
const NO_MENTORS: Mentor[] = [];
const NO_MENTEES: Mentee[] = [];
export type { RoundMode } from "./util";

/** Saved column choices of the user, by header text, so they survive the next export. */
function applySavedMapping(sheet: Sheet, role: Role): Sheet {
  const saved = loadJson<Record<string, string>>(`mapping:${role}`, {});
  const mapping = refineByContent(sheet, autoMap(sheet.headers, role));
  for (const [key, header] of Object.entries(saved)) {
    if (header === "") delete mapping[key];
    const idx = indexOfHeaderId(sheet.headers, header);
    if (idx >= 0) {
      for (const k of Object.keys(mapping)) if (mapping[k] === idx) delete mapping[k];
      mapping[key] = idx;
    }
  }
  return { ...sheet, role, mapping };
}

/** An image the user chose (signature, logo). Kept in the browser only if `remember` is ticked. */
function useStoredImage(key: string): [StoredImage | null, (v: StoredImage | null) => void] {
  const [img, setImg] = useState<StoredImage | null>(() => {
    const url = loadJson<string>(key, "");
    return url ? { dataUrl: url, remember: true } : null;
  });
  useEffect(() => saveJson(key, img?.remember ? img.dataUrl : ""), [key, img]);
  return [img, setImg];
}

export function App() {
  const [step, setStep] = useState<Step>(1);
  /** The start screen with the four tasks. The work of the open task stays in the background. */
  const [home, setHome] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [askTask, setAskTask] = useState<RoundMode | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const settingsInput = useRef<HTMLInputElement>(null);
  // Every screen starts at its top.
  useEffect(() => window.scrollTo(0, 0), [step, home]);
  const [sheets, setSheets] = useState<Partial<Record<Role, Sheet>>>({});
  const [sinceChoice, setSinceChoice] = useState<Date | null | undefined>(undefined); // undefined = automatic
  // Forms with a semester field: filter by semester instead of by date. undefined = automatic, null = all.
  const [semesterChoice, setSemesterChoice] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [rawConfig, setRawConfig] = usePersistent<MatchConfig>("config", DEFAULT_CONFIG);
  const [savedMail, saveMail] = usePersistent<MailSettings>("mail", DEFAULT_MAIL_SETTINGS);
  // Only changed templates are stored; all others always come from the newest defaults.
  const mail = useMemo(
    () => ({ ...savedMail, templates: { ...DEFAULT_MAIL_SETTINGS.templates, ...customTemplates(savedMail.templates) } }),
    [savedMail],
  );
  const setMail = (m: MailSettings) => saveMail({ ...m, templates: customTemplates(m.templates) as MailSettings["templates"] });
  const [roundMode, setRoundMode] = useState<RoundMode | null>(null);
  /** true if the app chose the main round itself (only exports were dropped). */
  const [autoMain, setAutoMain] = useState(false);
  const chooseMainIfOpen = () => {
    if (!roundMode) {
      setRoundMode("main");
      setAutoMain(true);
    }
  };
  const [memory, setMemory] = useState<{ state: MatchState; fileName: string } | null>(null);
  const [withdrawnNow, setWithdrawnNow] = useState<Set<string>>(new Set());
  const [reactivated, setReactivated] = useState<Set<string>>(new Set());
  const [fieldValues, setFieldValues] = usePersistent<Record<string, Field | "">>("fieldValues", {});
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [forbidden, setForbidden] = useState<Set<string>>(new Set());
  // Undo for manual changes in step 2, and a short notice with an "Undo" button.
  type Snapshot = { pairs: Pair[]; forbidden: Set<string>; withdrawnNow: Set<string>; reactivated: Set<string>; checked: Set<string> };
  /** `what` names the change ("Undo keep pair"), `at` is a person it was about: undo and redo show that place again. */
  type Change = { before: Snapshot; what: string; at: string };
  const [history, setHistory] = useState<Change[]>([]);
  const [future, setFuture] = useState<Change[]>([]);
  const [jump, setJump] = useState<{ id: string; n: number } | null>(null);
  const [toast, setToast] = useState<{ text: string; id: number; undo?: boolean; redo?: boolean } | null>(null);
  /** Pairs (pairKey) that a person looked at and kept, or chose by hand. A changed pair has a new key and counts as new. */
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const say = (text: string) => setToast({ text, id: Date.now() });
  /** The notice stays while the pointer or the keyboard is on it. */
  const [holdToast, setHoldToast] = useState(false);
  // Finishing the round: were the mails sent out, and which result was saved last?
  const [mailsOut, setMailsOut] = useState(false);
  const [saved, setSaved] = useState<{ file: string; sig: string } | null>(null);
  // Certificates: texts and signer are settings; the signature image is stored only if the user wants it.
  const [certSettings, setCertSettings] = usePersistent<CertificateSettings>("certificate", DEFAULT_CERTIFICATE_SETTINGS);
  const [signature, setSignature] = useStoredImage("signature");
  const [logo, setLogo] = useStoredImage("logo");
  // Certificate file for digital signatures: only in memory, gone after a reload.
  const [signKey, setSignKey] = useState<{ key: SignKey; info: SignKeyInfo } | null>(null);
  // Test mode: all mails to one address. Not stored – a reload turns it off.
  const [testTo, setTestTo] = useState("");

  // ---------------------------------------------------------------- settings file
  /** All settings in one file: to move them to another computer or give them to a colleague. */
  function exportSettings() {
    const data = {
      app: "MentorMatch settings",
      version: 1,
      savedAt: new Date().toISOString(),
      config: rawConfig,
      mail: savedMail,
      certificate: certSettings,
      signature: signature?.dataUrl ?? null,
      logo: logo?.dataUrl ?? null,
      mappingMentor: loadJson("mapping:mentor", {}),
      mappingMentee: loadJson("mapping:mentee", {}),
      fieldValues,
    };
    download(`MentorMatch-settings_${today()}.json`, JSON.stringify(data, null, 1), "application/json");
  }
  async function importSettings(f: File | undefined) {
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d?.app !== "MentorMatch settings") throw new Error("This is not a MentorMatch settings file.");
      if (d.config) setRawConfig({ ...DEFAULT_CONFIG, ...d.config });
      if (d.mail) saveMail({ ...DEFAULT_MAIL_SETTINGS, ...d.mail });
      if (d.certificate) setCertSettings({ ...DEFAULT_CERTIFICATE_SETTINGS, ...d.certificate });
      if (typeof d.signature === "string") setSignature({ dataUrl: d.signature, remember: true });
      if (typeof d.logo === "string") setLogo({ dataUrl: d.logo, remember: true });
      if (d.mappingMentor) saveJson("mapping:mentor", d.mappingMentor);
      if (d.mappingMentee) saveJson("mapping:mentee", d.mappingMentee);
      if (d.fieldValues) setFieldValues(d.fieldValues);
      setError("");
      say(`Settings loaded from “${f.name}”.`);
    } catch (e) {
      say(`The settings could not be loaded. ${(e as Error).message}`);
    }
  }

  // ---------------------------------------------------------------- import
  const autoSince = useMemo(() => {
    const guesses = (["mentor", "mentee"] as Role[])
      .map((r) => (sheets[r] ? guessRoundStart(toPeople(sheets[r]!, r, null).allDates) : null))
      .filter((d): d is Date => !!d);
    return guesses.length ? new Date(Math.min(...guesses.map((d) => d.getTime()))) : null;
  }, [sheets]);
  const state = roundMode === "late" ? memory?.state ?? null : null;
  // In a late round the date filter of the main round applies; people from the memory are always kept.
  const mainSince = state?.rounds[0]?.since ?? null;
  const since = sinceChoice === undefined ? mainSince ?? autoSince : sinceChoice;
  const keep = useMemo(() => new Set([...(state?.people.values() ?? [])].map((p) => p.email)), [state]);
  // Semester field: the semester of the main round in a late round, else the newest semester in the export.
  const semesters = useMemo(() => semestersIn([sheets.mentor, sheets.mentee]), [sheets]);
  const mainSemester = state?.rounds[0]?.semester ?? null;
  const semester = !semesters.length ? null : semesterChoice === undefined ? mainSemester ?? semesters[0].value : semesterChoice;

  const imports = useMemo(
    () => ({
      mentor: sheets.mentor ? toPeople(sheets.mentor, "mentor", since, fieldValues, keep, semester) : undefined,
      mentee: sheets.mentee ? toPeople(sheets.mentee, "mentee", since, fieldValues, keep, semester) : undefined,
    }),
    [sheets, since, fieldValues, keep, semester],
  );
  const importedMentors = imports.mentor?.people ?? NO_MENTORS;
  const importedMentees = imports.mentee?.people ?? NO_MENTEES;
  const ignoreLanguages = useMemo(() => frequentLanguageIds([...importedMentors, ...importedMentees]), [importedMentors, importedMentees]);
  const withData = (c: MatchConfig) => ({ ...resolveConfig(c), ignoreLanguages });
  const config = useMemo(() => withData(rawConfig), [rawConfig, ignoreLanguages]);

  // ---------------------------------------------------------------- round
  const ctx = useMemo(
    () => prepareRound(state, importedMentors, importedMentees, withdrawnNow, reactivated),
    [state, importedMentors, importedMentees, withdrawnNow, reactivated],
  );
  // Plus stand-ins for people from the memory who are missing in the export but have a pair.
  const emailChanges = useMemo(
    () => emailChangeCandidates(state, ctx, importedMentors, importedMentees),
    [state, ctx, importedMentors, importedMentees],
  );
  const bothRoles = useMemo(() => {
    const mentorEmails = new Set(importedMentors.map((m) => m.email));
    return importedMentees.filter((m) => mentorEmails.has(m.email)).map((m) => `${m.firstName} ${m.lastName} (${m.email})`);
  }, [importedMentors, importedMentees]);
  const allMentors = useMemo(() => [...importedMentors, ...ctx.ghostMentors], [importedMentors, ctx]);
  const allMentees = useMemo(() => [...importedMentees, ...ctx.ghostMentees], [importedMentees, ctx]);
  const mentors = useMemo(() => allMentors.filter((m) => !ctx.withdrawn.has(m.id)), [allMentors, ctx]);
  const mentees = useMemo(() => allMentees.filter((m) => !ctx.withdrawn.has(m.id)), [allMentees, ctx]);
  const fixed = useMemo(() => fixedKeys(ctx), [ctx]);
  const plan = useMemo(() => planMails(state, ctx, pairs, mentors, mentees), [state, ctx, pairs, mentors, mentees]);

  // New data -> fresh matching.
  useEffect(() => {
    setMailsOut(false);
    setSaved(null);
    setForbidden(new Set());
    setHistory([]);
    setFuture([]);
    setChecked(new Set());
    setWithdrawnNow(new Set());
    setReactivated(new Set());
    rerun(config, [], new Set(), new Set(), new Set());
  }, [importedMentors, importedMentees, ignoreLanguages, state]);

  async function onFiles(files: File[]) {
    if (!files.length) return;
    setError("");
    const next = { ...sheets };
    const memories: { state: MatchState; fileName: string }[] = [];
    const errors: string[] = [];
    for (const f of files) {
      try {
        const data = await f.arrayBuffer();
        const memoryState = /\.xlsx?$/i.test(f.name) ? readState(data) : null;
        if (memoryState) {
          memories.push({ state: memoryState, fileName: f.name });
          continue;
        }
        const sheet = readSheet(f.name, data);
        // One form for both roles: the export has a role column and holds mentors and mentees.
        const split = splitByRole(sheet);
        if (split) {
          for (const r of ["mentor", "mentee"] as Role[]) if (split[r]) next[r] = applySavedMapping(split[r]!, r);
          continue;
        }
        let role = sheet.role;
        if (!role) {
          // Neither form recognized: accept it only if it has the columns every registration has.
          const m = autoMap(sheet.headers, "mentor");
          if (!("email" in m) || !("subjectArea" in m || "studyProgram" in m)) {
            errors.push(`“${f.name}” does not look like a registration export (no email or study program column).`);
            continue;
          }
          role = !next.mentor ? "mentor" : !next.mentee ? "mentee" : "mentor";
        }
        next[role] = applySavedMapping(sheet, role);
      } catch (e) {
        errors.push(`“${f.name}” could not be read: ${(e as Error).message}`);
      }
    }
    if (memories.length) {
      // Several result Excels: the newest state wins (the last round, then the latest save).
      const last = (m: { state: MatchState }) => m.state.rounds[m.state.rounds.length - 1];
      memories.sort((x, y) => last(y).index - last(x).index || last(y).date.getTime() - last(x).date.getTime());
      setMemory(memories[0]);
      setRoundMode((m) => (isMemoryOnly(m) ? m : "late"));
      setAutoMain(false);
      if (memories.length > 1) {
        errors.push(`${memories.length} result Excels were dropped. The newest one is used: ${memories[0].fileName}.`);
      }
    }
    setError(errors.join(" "));
    setSheets(next);
    setSinceChoice(undefined);
    setSemesterChoice(undefined);
    // Only exports and nothing chosen yet: that is a main round.
    if (!memories.length && (next.mentor || next.mentee)) chooseMainIfOpen();
    if (memories.length || next.mentor || next.mentee) {
      setHome(false);
      setStep(1);
    }
  }

  function onDemo(late: boolean) {
    // The demo is an export of the new form (one file for both roles).
    // In a late round: the same demo plus a few registrations from September.
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(makeFormSample({ late }), { cellDates: true }), "Export");
    const sheet = readSheet(`DEMO form export${late ? " (September)" : ""}.xlsx`, XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
    const split = splitByRole(sheet)!;
    setSheets({ mentor: applySavedMapping(split.mentor!, "mentor"), mentee: applySavedMapping(split.mentee!, "mentee") });
    setSinceChoice(undefined);
    setSemesterChoice(undefined);
    setError("");
    if (!late) setRoundMode("main");
    setAutoMain(false);
    setHome(false);
    setStep(1);
  }

  // ---------------------------------------------------------------- choosing a task
  function openTask(m: RoundMode) {
    // The mode is part of the data: changing from or to a late round starts the matching again.
    if (m !== roundMode && history.length > 0 && (m === "late" || roundMode === "late")) return setAskTask(m);
    chooseTask(m);
  }
  function chooseTask(m: RoundMode) {
    if (m !== roundMode) {
      setRoundMode(m);
      setAutoMain(false);
      setSinceChoice(undefined);
      setSemesterChoice(undefined);
      setStep(1);
    }
    setAskTask(null);
    setError("");
    setHome(false);
  }
  const pickFiles = () => fileInput.current?.click();

  // Files can be dropped anywhere in the window. Without this, the browser would open the file and close the app.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (home || step === 1) onFiles([...(e.dataTransfer?.files ?? [])]);
      else say("To load other files, go back to “Files” first.");
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  });

  function onMapping(role: Role, key: string, idx: number | null) {
    const sheet = sheets[role];
    if (!sheet) return;
    const mapping = { ...sheet.mapping };
    if (idx == null) delete mapping[key];
    else {
      for (const k of Object.keys(mapping)) if (mapping[k] === idx) delete mapping[k];
      mapping[key] = idx;
    }
    const saved = loadJson<Record<string, string>>(`mapping:${role}`, {});
    saved[key] = idx == null ? "" : headerId(sheet.headers, idx);
    saveJson(`mapping:${role}`, saved);
    setSheets({ ...sheets, [role]: { ...sheet, mapping } });
  }

  function onSwapRoles() {
    const swap = (s: Sheet | undefined, role: Role) => (s ? applySavedMapping({ ...s, mapping: {} }, role) : undefined);
    setSheets({ mentor: swap(sheets.mentee, "mentor"), mentee: swap(sheets.mentor, "mentee") });
  }

  // ---------------------------------------------------------------- matching
  function rerun(cfg: MatchConfig, keepPairs = pairs, forb = forbidden, wNow = withdrawnNow, react = reactivated) {
    if (!importedMentors.length || !importedMentees.length) return setPairs([]);
    const locked = keepPairs
      .filter((p) => p.locked && !fixed.has(pairKey(p.mentorId, p.menteeId)))
      .map(({ mentorId, menteeId }) => ({ mentorId, menteeId }));
    const rm = matchRound(state, importedMentors, importedMentees, cfg, { withdrawnNow: wNow, reactivated: react, locked, forbidden: forb });
    setPairs(rm.pairs);
  }

  // ---------------------------------------------------------------- manual changes (with undo)
  const nameOf = (id: string) => {
    const x = [...allMentors, ...allMentees].find((m) => m.id === id);
    return x ? `${x.firstName} ${x.lastName}`.trim() : id;
  };
  const snapshot = (): Snapshot => ({ pairs, forbidden, withdrawnNow, reactivated, checked });
  /** Keeps the state before a change, so it can be undone. With a text, a short notice offers the undo. */
  function remember(text: string, what: string, at = "") {
    setHistory([...history.slice(-199), { before: snapshot(), what, at }]);
    setFuture([]);
    setToast(text ? { text, id: Date.now(), undo: true } : null);
  }
  const check = (...keys: string[]) => setChecked(new Set([...checked, ...keys]));
  /** "This pair is fine": it stays when the rest is matched again, and is not listed as a problem any more. */
  function onKeep(menteeId: string) {
    const pair = pairs.find((p) => p.menteeId === menteeId);
    if (!pair) return;
    remember("", "keep pair", menteeId);
    check(pairKey(pair.mentorId, menteeId));
    setPairs(pairs.map((p) => (p === pair ? { ...p, locked: true } : p)));
  }
  function onUndo() {
    const last = history[history.length - 1];
    if (!last) return;
    setFuture([...future, { ...last, before: snapshot() }]);
    setHistory(history.slice(0, -1));
    restore(last);
    setToast({ text: `Undone: ${last.what}.`, id: Date.now(), redo: true });
  }
  function onRedo() {
    const next = future[future.length - 1];
    if (!next) return;
    setHistory([...history, { ...next, before: snapshot() }]);
    setFuture(future.slice(0, -1));
    restore(next);
    setToast({ text: `Done again: ${next.what}.`, id: Date.now(), undo: true });
  }
  function restore({ before, at }: Change) {
    setPairs(before.pairs);
    setForbidden(before.forbidden);
    setWithdrawnNow(before.withdrawnNow);
    setReactivated(before.reactivated);
    setChecked(before.checked);
    setJump({ id: at, n: Date.now() });
  }
  // Ctrl/⌘ + Z, with Shift (or Ctrl + Y) again, in the matching step, but not while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (key !== "z" && !(key === "y" && e.ctrlKey))) return;
      if (home || step !== 2 || document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) onRedo();
      else onUndo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (!toast || holdToast) return;
    const t = setTimeout(() => setToast(null), 10000);
    return () => clearTimeout(t);
  }, [toast, holdToast]);

  /**
   * Keeps every current pair (except those with `dropId`) and matches only the people who are open now.
   * So a withdrawal changes nothing but the partner of the person who left.
   */
  function rematchAround(dropId: string | null, wNow: Set<string>, react: Set<string>): Pair[] {
    const keep = pairs.filter((p) => p.mentorId !== dropId && p.menteeId !== dropId);
    const wasLocked = new Map(keep.map((p) => [pairKey(p.mentorId, p.menteeId), p.locked]));
    const locked = keep
      .filter((p) => !fixed.has(pairKey(p.mentorId, p.menteeId)))
      .map(({ mentorId, menteeId }) => ({ mentorId, menteeId }));
    const rm = matchRound(state, importedMentors, importedMentees, config, { withdrawnNow: wNow, reactivated: react, locked, forbidden });
    return rm.pairs.map((p) => {
      const k = pairKey(p.mentorId, p.menteeId);
      return wasLocked.has(k) ? { ...p, locked: fixed.has(k) || wasLocked.get(k)! } : { ...p, locked: false };
    });
  }

  function onWithdraw(id: string) {
    const partners = pairs.filter((p) => p.mentorId === id || p.menteeId === id).map((p) => (p.mentorId === id ? p.menteeId : p.mentorId));
    const w = new Set(withdrawnNow).add(id);
    const r = new Set(reactivated);
    r.delete(id);
    const next = rematchAround(id, w, r);
    const oldKeys = new Set(pairs.map((p) => pairKey(p.mentorId, p.menteeId)));
    const notes = partners.map((x) => {
      const gotNew = next.some((p) => (p.mentorId === x || p.menteeId === x) && !oldKeys.has(pairKey(p.mentorId, p.menteeId)));
      const stillHas = next.some((p) => p.mentorId === x || p.menteeId === x);
      return gotNew ? `${nameOf(x)}: new partner found.` : stillHas ? `${nameOf(x)} keeps the other mentee(s).` : `${nameOf(x)}: no new partner for now.`;
    });
    remember([`${nameOf(id)} left the program.`, ...notes].join(" "), `${nameOf(id)} left the program`, partners[0]);
    setWithdrawnNow(w);
    setReactivated(r);
    setPairs(next);
  }

  function onReactivate(id: string) {
    const w = new Set(withdrawnNow);
    w.delete(id);
    const r = new Set(reactivated);
    if (state && [...state.people.values()].some((p) => p.email === id && p.status === "withdrawn")) r.add(id);
    remember(`${nameOf(id)} is back in the program.`, `${nameOf(id)} is back in the program`, id);
    setWithdrawnNow(w);
    setReactivated(r);
    setPairs(rematchAround(null, w, r));
  }

  const byId = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id)!;

  function onAssign(menteeId: string, mentorId: string) {
    const before = pairs.find((p) => p.menteeId === menteeId);
    remember(
      before
        ? `${nameOf(menteeId)} now has ${nameOf(mentorId)} instead of ${nameOf(before.mentorId)}.`
        : `${nameOf(menteeId)} now has ${nameOf(mentorId)} as mentor.`,
      `new mentor for ${nameOf(menteeId)}`, menteeId,
    );
    check(pairKey(mentorId, menteeId));
    const forb = new Set(forbidden);
    forb.delete(pairKey(mentorId, menteeId));
    setForbidden(forb);
    const pair = makePair(byId(mentors, mentorId), byId(mentees, menteeId), config, true);
    const rest = pairs.filter((p) => p.menteeId !== menteeId);
    const order = new Map(mentors.map((m, i) => [m.id, i]));
    setPairs([...rest, pair].sort((a, b) => order.get(a.mentorId)! - order.get(b.mentorId)!));
  }

  /** Mentor side: give the mentor `newMenteeId`, replacing `replaceMenteeId` (or as an extra mentee). */
  function onSetMentee(mentorId: string, newMenteeId: string, replaceMenteeId: string | null) {
    const c = planMenteeChange(pairs, fixed, mentors, mentees, config, mentorId, newMenteeId, replaceMenteeId);
    const mentor = nameOf(mentorId);
    const neu = nameOf(newMenteeId);
    const from = c.fromMentorId ? nameOf(c.fromMentorId) : "";
    const old = c.oldMenteeId ? nameOf(c.oldMenteeId) : "";
    const text =
      c.kind === "swap"
        ? `Swapped: ${neu} is now with ${mentor}, ${old} with ${from}.`
        : c.kind === "replace"
          ? `${mentor} now has ${neu} instead of ${old}. ${old} is without a mentor.`
          : c.kind === "add"
            ? `${mentor} now also has ${neu}.`
            : `${neu} moved from ${from} to ${mentor}.` +
              (old ? ` ${old} does not fit ${from} and is now without a mentor.` : ` ${from} has one mentee less.`);
    remember(text, `new mentee for ${mentor}`, replaceMenteeId ?? newMenteeId);
    const forb = new Set(forbidden);
    for (const f of c.forbid) forb.add(pairKey(f.mentorId, f.menteeId));
    for (const a of c.add) forb.delete(pairKey(a.mentorId, a.menteeId));
    check(pairKey(mentorId, newMenteeId));
    setForbidden(forb);
    const order = new Map(mentors.map((m, i) => [m.id, i]));
    const next = applyMenteeChange(pairs, c, (m, e) => makePair(byId(mentors, m), byId(mentees, e), config, true));
    setPairs(next.sort((a, b) => order.get(a.mentorId)! - order.get(b.mentorId)!));
  }

  function onUnassign(menteeId: string) {
    const pair = pairs.find((p) => p.menteeId === menteeId);
    if (!pair) return;
    remember(`Pair released: ${nameOf(menteeId)} is now without a mentor.`, `release the pair of ${nameOf(menteeId)}`, menteeId);
    setForbidden(new Set(forbidden).add(pairKey(pair.mentorId, menteeId)));
    setPairs(pairs.filter((p) => p.menteeId !== menteeId));
  }

  // What the result Excel would contain: pairs and withdrawals. A different value means "not saved".
  const resultSig = useMemo(
    () => JSON.stringify([pairs.map((p) => pairKey(p.mentorId, p.menteeId)).sort(), [...ctx.withdrawn].sort()]),
    [pairs, ctx],
  );
  const unsaved = !isMemoryOnly(roundMode) && pairs.length > 0 && step >= 2 && saved?.sig !== resultSig;
  // Closing the tab with a result that is not saved: the browser asks first.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function onExcel() {
    const next = nextState(state, ctx, allMentors, allMentees, pairs, plan, since, new Date(), semester);
    const open = unmatchedWithReasons(mentors, mentees, pairs, forbidden, config);
    const wb = buildWorkbook({
      mentors, mentees, pairs, unmatchedMentees: open.mentees, unmatchedMentors: open.mentors,
      config, since, state: next, firstRound: ctx.firstRound,
    });
    // Date and time in the name: every save is a new version, older versions stay.
    const label = roundSlug(ctx.roundIndex);
    const savedAt = next.rounds[next.rounds.length - 1].date;
    // A test run must not count as a saved round (warnings about a second main round, newer files).
    if (!testTo) saveJson("lastSaved", { round: ctx.roundIndex, date: savedAt.toISOString() });
    const file = `MentorMatch_${today()}_${nowTime()}_${label}${testTo ? "_TEST" : ""}.xlsx`;
    download(file, workbookBytes(wb), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    setSaved({ file, sig: resultSig });
  }

  const roundReady = roundMode === "main" || (roundMode === "late" && !!memory);
  const ready = importedMentors.length > 0 && importedMentees.length > 0 && roundReady;
  const broadcastOnly = isMemoryOnly(roundMode);
  const broadcastReady = broadcastOnly ? !!memory : ready;

  // Recipients for the broadcast: the loaded memory, or the current result of this session.
  const broadcast = useMemo(() => {
    if (home || (step !== 4 && step !== 5)) return null;
    if (broadcastOnly) {
      if (!memory) return null;
      const last = memory.state.rounds[memory.state.rounds.length - 1];
      return {
        recipients: recipientsFromState(memory.state),
        source: `${memory.fileName}, ${roundLabel(last.index)} of ${fmtDateTime(last.date)}`,
      };
    }
    if (!ready) return null;
    const next = nextState(state, ctx, allMentors, allMentees, pairs, plan, since, new Date(), semester);
    return { recipients: recipientsFromState(next), source: `this round (${roundLabel(ctx.roundIndex)})` };
  }, [home, step, broadcastOnly, memory, ready, state, ctx, allMentors, allMentees, pairs, plan, since, semester]);
  // The semester belongs to the main round: its date from the memory, or today for a new main round.
  // Best from the mentees' arrival dates; else from the date of the main round.
  // With a semester field, the form says it; the mail text starts lowercase ("winter semester 2026/27").
  const semesterHint = useMemo(() => {
    const fromForm = broadcastOnly ? memory?.state.rounds[0]?.semester : semester;
    if (fromForm) return fromForm.charAt(0).toLowerCase() + fromForm.slice(1);
    return (
      (!broadcastOnly && semesterFromArrivals(importedMentees.map((m) => m.arrivalDate))) ||
      suggestSemester((broadcastOnly ? memory?.state : state)?.rounds[0]?.date ?? new Date())
    );
  }, [broadcastOnly, importedMentees, memory, state, semester]);
  // Only the steps of the chosen task. A broadcast mail can follow a round; its step appears only while it is open.
  const steps: [Step, string][] =
    roundMode === "broadcast"
      ? [[1, "Files"], [4, "Broadcast"]]
      : roundMode === "certificates"
        ? [[1, "Files"], [5, "Certificates"]]
        : [[1, "Files"], [2, "Matching"], [3, "Mails"], ...(step === 4 ? ([[4, "Broadcast"]] as [Step, string][]) : [])];
  const roundTag = broadcastOnly || !roundReady ? taskOf(roundMode).name : roundLabel(ctx.roundIndex);
  const enabled = (n: Step) => n === 1 || (n >= 4 ? broadcastReady : !broadcastOnly && ready);
  const savedNow = !!saved && saved.sig === resultSig;
  // While something on the page itself is still to do (check pairs, save the result), that button is the prominent one.
  const looksLeft = useMemo(() => {
    const look = pairsNeedingLook(pairs, mentors, config);
    return pairs.filter((x) => look.has(x.menteeId) && !fixed.has(pairKey(x.mentorId, x.menteeId)) && !checked.has(pairKey(x.mentorId, x.menteeId))).length;
  }, [pairs, mentors, config, fixed, checked]);
  // The title of the browser tab says where you are.
  const place = home || !roundMode ? "" : `${steps.find(([n]) => n === step)?.[1] ?? ""}, ${roundTag}`;
  useEffect(() => {
    document.title = place ? `${place} – MentorMatch` : "MentorMatch";
  }, [place]);
  /** The next step is always at the same place: at the right of the bar at the top. */
  const next: { label: string; go: () => void; off?: string; quiet?: boolean } | null =
    step === 1
      ? {
          label: roundMode === "broadcast" ? "Continue to broadcast" : roundMode === "certificates" ? "Continue to certificates" : "Continue to matching",
          go: () => setStep(roundMode === "certificates" ? 5 : broadcastOnly ? 4 : 2),
          off: (broadcastOnly ? broadcastReady : ready) ? undefined : "Load the files first",
        }
      : step === 2
        ? { label: "Continue to mails", go: () => setStep(3), quiet: looksLeft > 0 }
        : step === 3
          ? {
              label: "Done",
              quiet: !savedNow,
              go: () => {
                if (savedNow) return setHome(true);
                document.querySelector(".save")?.scrollIntoView({ block: "center", behavior: "smooth" });
                say("Save the result Excel first. You need it for the next round.");
              },
            }
          : null;

  return (
    <div class="app">
      <input
        ref={fileInput} class="sr" type="file" multiple tabIndex={-1} aria-hidden="true" accept=".xlsx,.xls,.csv,.html,.htm"
        onChange={(e) => {
          const el = e.target as HTMLInputElement;
          onFiles([...(el.files ?? [])]);
          el.value = "";
        }}
      />
      <input
        ref={settingsInput} class="sr settings-file" type="file" tabIndex={-1} aria-hidden="true" accept=".json,application/json"
        onChange={(e) => {
          const el = e.target as HTMLInputElement;
          importSettings(el.files?.[0]);
          el.value = "";
        }}
      />
      <header class="toolbar">
        <div class="bar">
          <button class="brand" onClick={() => setHome(true)} title={home ? undefined : "Back to all tasks"} disabled={home}>
            {!home && <Icon name="back" size={16} />}
            <span class="logo"><Icon name="pair" size={24} /></span>
            <span>MentorMatch</span>
          </button>
          {!home && <span class="round-tag">{roundTag}</span>}
          {testTo && <span class="round-tag test">Test mode</span>}
          {!home && (
            <nav class="steps" aria-label="Steps">
              {steps.map(([n, label], i) => {
                const done = step > n && n < 4 && enabled(n);
                return (
                  <button class={cls(step === n && "active", done && "done")} aria-current={step === n ? "step" : undefined} disabled={!enabled(n)} onClick={() => setStep(n)}>
                    <span class="num">{done ? <Icon name="check" size={12} title="Done" /> : i + 1}</span>
                    {label}
                  </button>
                );
              })}
            </nav>
          )}
          <div class="bar-end">
            <button class="plain" onClick={() => setShowGuide(true)}>Guide</button>
            <Menu label="Settings">
              <button onClick={exportSettings} title="Rules, texts, signature and logo, for another computer or a colleague">Save settings to a file</button>
              <button onClick={() => settingsInput.current?.click()}>Load settings from a file…</button>
            </Menu>
            {!home && next && <button class={cls("next", !next.quiet && "primary")} disabled={!!next.off} title={next.off} onClick={next.go}>{next.label}</button>}
          </div>
        </div>
      </header>
      <main>
        {home && (
          <>
            {error && <div class="page narrow"><Note tone="warn">{error}</Note></div>}
            <StartScreen
              current={sheets.mentor || sheets.mentee || memory ? roundMode : null}
              onChoose={openTask}
              onResume={() => setHome(false)}
              onDemo={() => onDemo(false)}
              onGuide={() => setShowGuide(true)}
              onPickFiles={pickFiles}
            />
          </>
        )}
        {!home && step === 1 && roundMode && (
          <ImportStep
            sheets={sheets}
            imports={imports}
            roundMode={roundMode}
            autoMain={autoMain && roundMode === "main"}
            onRoundMode={openTask}
            memory={memory}
            onClearMemory={() => setMemory(null)}
            emailChanges={emailChanges}
            onMergeEmail={(c) => memory && setMemory({ ...memory, state: renameInState(memory.state, c) })}
            bothRoles={bothRoles}
            ctx={ctx}
            since={since}
            autoSince={mainSince ?? autoSince}
            sinceFromMain={!!mainSince}
            onPickFiles={pickFiles}
            onDemo={() => onDemo(roundMode === "late")}
            onRemove={(r) => setSheets({ ...sheets, [r]: undefined })}
            onSwapRoles={onSwapRoles}
            onMapping={onMapping}
            onSince={setSinceChoice}
            semesters={semesters}
            semester={semester}
            semesterFromMain={!!mainSemester}
            onSemester={setSemesterChoice}
            fieldValues={fieldValues}
            onFieldValue={(key, f) => setFieldValues({ ...fieldValues, [key]: f })}
            error={error}
          />
        )}
        {!home && step === 2 && ready && !broadcastOnly && (
          <MatchStep
            mentors={mentors}
            mentees={mentees}
            pairs={pairs}
            forbidden={forbidden}
            fixed={fixed}
            ctx={ctx}
            allMentors={allMentors}
            allMentees={allMentees}
            onWithdraw={onWithdraw}
            onReactivate={onReactivate}
            config={config}
            onConfig={(c) => {
              setRawConfig(c);
              rerun(withData(c));
            }}
            onAssign={onAssign}
            onSetMentee={onSetMentee}
            onUnassign={onUnassign}
            onToggleLock={(id) => setPairs(pairs.map((p) => (p.menteeId === id ? { ...p, locked: !p.locked } : p)))}
            onReoptimize={() => {
              remember("Matched again. Pinned pairs stayed.", "match again");
              rerun(config);
            }}
            onReset={() => {
              remember("All changes to pairs are removed.", "remove all changes");
              setForbidden(new Set());
              setChecked(new Set());
              rerun(config, [], new Set());
            }}
            checked={checked}
            onKeep={onKeep}
            onAllChecked={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            undo={history[history.length - 1]?.what}
            onUndo={onUndo}
            redo={future[future.length - 1]?.what}
            onRedo={onRedo}
            jump={jump}
          />
        )}
        {!home && step === 3 && ready && !broadcastOnly && (
          <ExportStep
            mentors={allMentors}
            mentees={allMentees}
            plan={plan}
            roundIndex={ctx.roundIndex}
            mail={mail}
            onMail={setMail}
            onExcel={onExcel}
            onBroadcast={() => setStep(4)}
            saved={saved && { file: saved.file, current: saved.sig === resultSig }}
            mailsOut={mailsOut}
            semesterHint={semesterHint}
            testTo={testTo}
            onTestTo={setTestTo}
            onMailsOut={() => setMailsOut(true)}
          />
        )}
        {step === 4 && broadcast && (
          <BroadcastStep recipients={broadcast.recipients} source={broadcast.source} mail={mail} onMail={setMail} semesterHint={semesterHint} testTo={testTo} onTestTo={setTestTo} />
        )}
        {step === 5 && broadcast && (
          <CertificateStep
            recipients={broadcast.recipients}
            source={broadcast.source}
            mail={mail}
            onMail={setMail}
            settings={certSettings}
            onSettings={setCertSettings}
            signature={signature}
            onSignature={setSignature}
            logo={logo}
            onLogo={setLogo}
            signKey={signKey}
            onSignKey={setSignKey}
            semesterHint={semesterHint}
            testTo={testTo}
            onTestTo={setTestTo}
          />
        )}
      </main>
      {showGuide && <Guide topic={home || !roundMode ? "main" : step === 3 ? "send" : roundMode} onClose={() => setShowGuide(false)} />}
      {askTask && (
        <Confirm title={`Change to “${taskOf(askTask).name}”?`} action="Change the task" onYes={() => chooseTask(askTask)} onNo={() => setAskTask(null)}>
          <p>The matching starts again, and your changes in this round are lost.</p>
        </Confirm>
      )}
      {dragging && (
        <div class="drop-overlay"><div><Icon name="download" size={34} /><strong>Drop to load</strong></div></div>
      )}
      {toast && (
        <div
          class="toast" role="status" key={toast.id}
          onMouseEnter={() => setHoldToast(true)} onMouseLeave={() => setHoldToast(false)}
          onFocusCapture={() => setHoldToast(true)} onBlurCapture={() => setHoldToast(false)}
        >
          <span>{toast.text}</span>
          {toast.undo && step === 2 && !home && history.length > 0 && <button onClick={onUndo}>Undo</button>}
          {toast.redo && step === 2 && !home && future.length > 0 && <button onClick={onRedo}>Redo</button>}
          <button class="icon-btn" title="Close" aria-label="Close" onClick={() => { setHoldToast(false); setToast(null); }}><Icon name="close" size={16} /></button>
        </div>
      )}
    </div>
  );
}
