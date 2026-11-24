import { useEffect, useMemo, useState } from "preact/hooks";
import * as XLSX from "xlsx-js-style";
import { candidatesFor, makePair, pairKey, resolveConfig } from "../engine/match";
import { DEFAULT_CONFIG, type Field, type MatchConfig, type Mentee, type Mentor, type Pair, type UnmatchedMentee } from "../engine/types";
import { autoMap, headerId, indexOfHeaderId, type Role } from "../io/columns";
import { DEFAULT_MAIL_SETTINGS, type MailSettings } from "../io/email";
import { buildWorkbook, workbookBytes } from "../io/exporter";
import { frequentLanguageIds, guessRoundStart, readSheet, refineByContent, toPeople, type Sheet } from "../io/importer";
import { makeSample } from "../io/sample";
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
import { recipientsFromState } from "../io/broadcast";
import { fmtDateTime } from "../io/format";
import { ExportStep } from "./ExportStep";
import { Guide } from "./Guide";
import { ImportStep } from "./ImportStep";
import { MatchStep } from "./MatchStep";
import { cls, download, loadJson, nowTime, saveJson, today, usePersistent } from "./util";

type Step = 1 | 2 | 3 | 4;
const NO_MENTORS: Mentor[] = [];
const NO_MENTEES: Mentee[] = [];
export type RoundMode = "main" | "late" | "broadcast";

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

export function App() {
  const [step, setStep] = useState<Step>(1);
  const [showGuide, setShowGuide] = useState(false);
  const [sheets, setSheets] = useState<Partial<Record<Role, Sheet>>>({});
  const [sinceChoice, setSinceChoice] = useState<Date | null | undefined>(undefined); // undefined = automatic
  const [error, setError] = useState("");
  const [rawConfig, setRawConfig] = usePersistent<MatchConfig>("config", DEFAULT_CONFIG);
  const [savedMail, setMail] = usePersistent<MailSettings>("mail", DEFAULT_MAIL_SETTINGS);
  // New template kinds must exist also when older templates are saved in the browser.
  const mail = useMemo(
    () => ({ ...savedMail, templates: { ...DEFAULT_MAIL_SETTINGS.templates, ...savedMail.templates } }),
    [savedMail],
  );
  const [roundMode, setRoundMode] = useState<RoundMode | null>(null);
  const [memory, setMemory] = useState<{ state: MatchState; fileName: string } | null>(null);
  const [withdrawnNow, setWithdrawnNow] = useState<Set<string>>(new Set());
  const [reactivated, setReactivated] = useState<Set<string>>(new Set());
  const [fieldValues, setFieldValues] = usePersistent<Record<string, Field | "">>("fieldValues", {});
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [forbidden, setForbidden] = useState<Set<string>>(new Set());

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

  const imports = useMemo(
    () => ({
      mentor: sheets.mentor ? toPeople(sheets.mentor, "mentor", since, fieldValues, keep) : undefined,
      mentee: sheets.mentee ? toPeople(sheets.mentee, "mentee", since, fieldValues, keep) : undefined,
    }),
    [sheets, since, fieldValues, keep],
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
    setForbidden(new Set());
    setWithdrawnNow(new Set());
    setReactivated(new Set());
    rerun(config, [], new Set(), new Set(), new Set());
  }, [importedMentors, importedMentees, ignoreLanguages, state]);

  async function onFiles(files: File[]) {
    setError("");
    const next = { ...sheets };
    for (const f of files) {
      try {
        const data = await f.arrayBuffer();
        const memoryState = /\.xlsx?$/i.test(f.name) ? readState(data) : null;
        if (memoryState) {
          setMemory({ state: memoryState, fileName: f.name });
          setRoundMode((m) => (m === "broadcast" ? m : "late"));
          continue;
        }
        const sheet = readSheet(f.name, data);
        let role = sheet.role;
        if (!role) role = !next.mentor ? "mentor" : !next.mentee ? "mentee" : "mentor";
        next[role] = applySavedMapping(sheet, role);
      } catch (e) {
        setError(`“${f.name}” could not be read: ${(e as Error).message}`);
      }
    }
    setSheets(next);
    setSinceChoice(undefined);
  }

  function onDemo() {
    const s = makeSample();
    const toBuf = (rows: unknown[][]) => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), "Export");
      return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    };
    setSheets({
      mentor: applySavedMapping(readSheet("DEMO Mentor Registration.xlsx", toBuf(s.mentors)), "mentor"),
      mentee: applySavedMapping(readSheet("DEMO Mentee Registration.xlsx", toBuf(s.mentees)), "mentee"),
    });
    setSinceChoice(undefined);
  }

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

  function onWithdraw(id: string) {
    const w = new Set(withdrawnNow).add(id);
    const r = new Set(reactivated);
    r.delete(id);
    setWithdrawnNow(w);
    setReactivated(r);
    rerun(config, pairs.filter((p) => p.mentorId !== id && p.menteeId !== id), forbidden, w, r);
  }

  function onReactivate(id: string) {
    const w = new Set(withdrawnNow);
    w.delete(id);
    const r = new Set(reactivated);
    if (state && [...state.people.values()].some((p) => p.email === id && p.status === "withdrawn")) r.add(id);
    setWithdrawnNow(w);
    setReactivated(r);
    rerun(config, pairs, forbidden, w, r);
  }

  const byId = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id)!;

  function onAssign(menteeId: string, mentorId: string) {
    const forb = new Set(forbidden);
    forb.delete(pairKey(mentorId, menteeId));
    setForbidden(forb);
    const pair = makePair(byId(mentors, mentorId), byId(mentees, menteeId), config, true);
    const rest = pairs.filter((p) => p.menteeId !== menteeId);
    const order = new Map(mentors.map((m, i) => [m.id, i]));
    setPairs([...rest, pair].sort((a, b) => order.get(a.mentorId)! - order.get(b.mentorId)!));
  }

  function onUnassign(menteeId: string) {
    const pair = pairs.find((p) => p.menteeId === menteeId);
    if (!pair) return;
    setForbidden(new Set(forbidden).add(pairKey(pair.mentorId, menteeId)));
    setPairs(pairs.filter((p) => p.menteeId !== menteeId));
  }

  function unmatchedMentees(): UnmatchedMentee[] {
    const matched = new Set(pairs.map((p) => p.menteeId));
    return mentees
      .filter((m) => !matched.has(m.id))
      .map((m) => ({
        id: m.id,
        reason: candidatesFor(m, mentors, config).some((c) => c.score.compatible && !forbidden.has(pairKey(c.mentor.id, m.id)))
          ? "allMentorsFull"
          : "noCompatibleMentor",
      }));
  }

  function onExcel() {
    const next = nextState(state, ctx, allMentors, allMentees, pairs, plan, since);
    const wb = buildWorkbook({ mentors, mentees, pairs, unmatchedMentees: unmatchedMentees(), config, since, state: next, firstRound: ctx.firstRound });
    // Date and time in the name: every save is a new version, older versions stay.
    const label = roundSlug(ctx.roundIndex);
    const savedAt = next.rounds[next.rounds.length - 1].date;
    saveJson("lastSaved", { round: ctx.roundIndex, date: savedAt.toISOString() });
    download(`MentorMatch_${today()}_${nowTime()}_${label}.xlsx`, workbookBytes(wb), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  const roundReady = roundMode === "main" || (roundMode === "late" && !!memory);
  const ready = importedMentors.length > 0 && importedMentees.length > 0 && roundReady;
  const broadcastOnly = roundMode === "broadcast";
  const broadcastReady = broadcastOnly ? !!memory : ready;

  // Recipients for the broadcast: the loaded memory, or the current result of this session.
  const broadcast = useMemo(() => {
    if (step !== 4) return null;
    if (broadcastOnly) {
      if (!memory) return null;
      const last = memory.state.rounds[memory.state.rounds.length - 1];
      return {
        recipients: recipientsFromState(memory.state),
        source: `${memory.fileName} (${roundLabel(last.index)} of ${fmtDateTime(last.date)})`,
      };
    }
    if (!ready) return null;
    const next = nextState(state, ctx, allMentors, allMentees, pairs, plan, since);
    return { recipients: recipientsFromState(next), source: `current result of this session (${roundLabel(ctx.roundIndex)}, not saved yet)` };
  }, [step, broadcastOnly, memory, ready, state, ctx, allMentors, allMentees, pairs, plan, since]);
  const steps: [Step, string][] = [[1, "Load"], [2, "Check matching"], [3, "Mails & result"], [4, "Broadcast"]];
  const roundTag = broadcastOnly ? "Broadcast" : roundReady ? roundLabel(ctx.roundIndex) : "";
  const enabled = (n: Step) => n === 1 || (n === 4 ? broadcastReady : !broadcastOnly && ready);

  return (
    <div class="app">
      <header>
        <div class="brand">
          <span class="logo" aria-hidden="true"><i /><i /></span>
          <div>
            <h1>MentorMatch</h1>
            <div class="muted small">
              CIT Mentoring Programs · MINGA · Buddy · MIX
              {roundTag && <span class="round-tag">{roundTag}</span>}
            </div>
          </div>
        </div>
        <button class="guide-btn" onClick={() => setShowGuide(true)}>? Guide</button>
        <nav class="steps">
          {steps.map(([n, label]) => (
            <button class={cls(step === n && "active", !enabled(n) && "disabled")} disabled={!enabled(n)} onClick={() => setStep(n)}>
              <span class="num">{n}</span>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {step === 1 && (
          <ImportStep
            sheets={sheets}
            imports={imports}
            roundMode={roundMode}
            onRoundMode={(m) => {
              setRoundMode(m);
              setSinceChoice(undefined);
            }}
            memory={memory}
            onClearMemory={() => setMemory(null)}
            emailChanges={emailChanges}
            onMergeEmail={(c) => memory && setMemory({ ...memory, state: renameInState(memory.state, c) })}
            bothRoles={bothRoles}
            ctx={ctx}
            ready={broadcastOnly ? broadcastReady : ready}
            since={since}
            autoSince={mainSince ?? autoSince}
            sinceFromMain={!!mainSince}
            onFiles={onFiles}
            onDemo={onDemo}
            onRemove={(r) => setSheets({ ...sheets, [r]: undefined })}
            onSwapRoles={onSwapRoles}
            onMapping={onMapping}
            onSince={setSinceChoice}
            fieldValues={fieldValues}
            onFieldValue={(key, f) => setFieldValues({ ...fieldValues, [key]: f })}
            onNext={() => setStep(broadcastOnly ? 4 : 2)}
            error={error}
          />
        )}
        {step === 2 && ready && !broadcastOnly && (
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
            onUnassign={onUnassign}
            onToggleLock={(id) => setPairs(pairs.map((p) => (p.menteeId === id ? { ...p, locked: !p.locked } : p)))}
            onReoptimize={() => rerun(config)}
            onReset={() => {
              setForbidden(new Set());
              rerun(config, [], new Set());
            }}
            onNext={() => setStep(3)}
          />
        )}
        {step === 3 && ready && !broadcastOnly && (
          <ExportStep
            mentors={allMentors}
            mentees={allMentees}
            plan={plan}
            roundIndex={ctx.roundIndex}
            mail={mail}
            onMail={setMail}
            onExcel={onExcel}
            onBroadcast={() => setStep(4)}
          />
        )}
        {step === 4 && broadcast && (
          <BroadcastStep recipients={broadcast.recipients} source={broadcast.source} mail={mail} onMail={setMail} />
        )}
      </main>
      {showGuide && <Guide onClose={() => setShowGuide(false)} />}
      <footer class="muted small">
        All data stays in this browser. · MentorMatch · min-cost-flow matching
      </footer>
    </div>
  );
}
