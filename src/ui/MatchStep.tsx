import { useMemo, useState } from "preact/hooks";
import { candidatesFor, capacityOf, computeStats } from "../engine/match";
import { DEFAULT_WEIGHTS, type Field, type MatchConfig, type Mentee, type Mentor, type Pair, type Weights } from "../engine/types";
import { blockerText, chipClass, FIELD_NAME, fieldName, fmtDate, fullName, reasonText, unmatchedText } from "../io/format";
import { pairKey } from "../engine/match";
import { roundLabel, type RoundContext } from "../io/rounds";
import { menteeOpenReason, mentorOpenReason, type OpenReason } from "../io/openReasons";
import { pairsNeedingLook } from "../io/attention";
import { PairPanel, type Selection } from "./PairPanel";
import { cls } from "./util";

interface Props {
  mentors: Mentor[];
  mentees: Mentee[];
  pairs: Pair[];
  forbidden: Set<string>;
  config: MatchConfig;
  onConfig: (c: MatchConfig) => void;
  onAssign: (menteeId: string, mentorId: string) => void;
  onSetMentee: (mentorId: string, newMenteeId: string, replaceMenteeId: string | null) => void;
  onUnassign: (menteeId: string) => void;
  onToggleLock: (menteeId: string) => void;
  onReoptimize: () => void;
  onReset: () => void;
  onNext: () => void;
  /** Pairs from earlier rounds: fixed, cannot be changed here. */
  fixed: Set<string>;
  ctx: RoundContext;
  allMentors: Mentor[];
  allMentees: Mentee[];
  onWithdraw: (id: string) => void;
  onReactivate: (id: string) => void;
}

const WEIGHT_LABELS: [keyof Weights, string, string][] = [
  ["hobby", "Shared hobby", "Per shared hobby (priority 1 counts most)."],
  ["hobbyArea", "Similar interests", "Different hobbies from the same area, e.g. sports."],
  ["language", "Shared language", "English does not count – everybody speaks it."],
  ["germanWish", "Wish for a German-speaking mentor", "Bonus if met, penalty if not."],
  ["genderWish", "Same-gender wish", "Penalty if not met."],
  ["preferredCountry", "Mentor's preferred country", "Bonus if the mentee comes from that country."],
  ["sameProgram", "Same study program", ""],
  ["sameLevel", "Same level (BSc/MSc)", ""],
  ["availability", "Penalty: mentor arrives after the mentee", "Full penalty from 30 days."],
  ["ageGap", "Penalty: large age gap", "From 5 years, full penalty from 10 years."],
];

export function MatchStep(p: Props) {
  const [filter, setFilter] = useState<Field | "all">("all");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const late = p.ctx.roundIndex > 0;
  // Which pairs to show: all, only the new ones of a late round, or only those that need a look.
  const [view, setView] = useState<"all" | "new" | "look">(late ? "new" : "all");
  const newPairs = p.pairs.filter((x) => !p.fixed.has(pairKey(x.mentorId, x.menteeId))).length;
  // Pairs of earlier rounds were decided and mailed already: only this round's pairs can need a look.
  const look = useMemo(() => {
    const all = pairsNeedingLook(p.pairs, p.mentors, p.config);
    const old = new Set(p.pairs.filter((x) => p.fixed.has(pairKey(x.mentorId, x.menteeId))).map((x) => x.menteeId));
    return new Map([...all].filter(([id]) => !old.has(id)));
  }, [p.pairs, p.mentors, p.config, p.fixed]);
  const withdrawnPeople = [...p.allMentors, ...p.allMentees].filter((x) => p.ctx.withdrawn.has(x.id));
  const mentorById = useMemo(() => new Map(p.mentors.map((m) => [m.id, m])), [p.mentors]);
  const menteeById = useMemo(() => new Map(p.mentees.map((m) => [m.id, m])), [p.mentees]);
  const load = useMemo(() => {
    const l = new Map<string, number>();
    for (const x of p.pairs) l.set(x.mentorId, (l.get(x.mentorId) ?? 0) + 1);
    return l;
  }, [p.pairs]);
  const stats = computeStats(p.pairs, p.mentors, p.mentees);
  const matchedIds = new Set(p.pairs.map((x) => x.menteeId));
  const openMentees = p.mentees.filter((m) => !matchedIds.has(m.id));
  const freeMentors = p.mentors.filter((m) => !load.has(m.id));

  const q = query.trim().toLowerCase();
  const visible = (fields: (Field | null)[], text: string) =>
    (filter === "all" || fields.includes(filter)) && (!q || text.toLowerCase().includes(q));



  const shown = p.pairs.flatMap((pair) => {
    const mr = mentorById.get(pair.mentorId);
    const me = menteeById.get(pair.menteeId);
    if (!mr || !me) return [];
    if (!visible([mr.field, me.field], `${fullName(mr)} ${mr.email} ${fullName(me)} ${me.email}`)) return [];
    if (view === "new" && p.fixed.has(pairKey(mr.id, me.id))) return [];
    if (view === "look" && !look.has(me.id)) return [];
    return [{ pair, mr, me }];
  });

  const setW = (k: keyof Weights, v: number) => p.onConfig({ ...p.config, weights: { ...p.config.weights, [k]: v } });
  const locked = p.pairs.filter((x) => x.locked && !p.fixed.has(pairKey(x.mentorId, x.menteeId))).length;

  return (
    <section class="step">
      <div class="stats">
        {late && <Stat value={newPairs} label={`new pairs (${roundLabel(p.ctx.roundIndex)})`} good={newPairs > 0} />}
        <Stat value={`${stats.matched}/${stats.mentees}`} label="mentees with a mentor" good={stats.matched === stats.mentees} />
        <Stat value={stats.crossField} label="other field (Math↔Informatics)" warn={stats.crossField > 0} />
        <Stat value={stats.mentorsWithSeveral} label="mentors with several mentees" />
        <Stat value={`${p.mentors.length - freeMentors.length}/${p.mentors.length}`} label="mentors with a mentee" good={freeMentors.length === 0} />
        <Stat value={look.size} label="pairs need a look" warn={look.size > 0} onClick={() => setView("look")} />
      </div>

      <details class="card rules">
        <summary>
          <strong>Rules & weights</strong>
          <span class="muted small"> · changes recalculate the matching at once (fixed pairs stay)</span>
        </summary>
        <div class="rules-grid">
          <label class="check">
            <input
              type="checkbox"
              checked={p.config.crossFieldPairs.length > 0}
              onChange={(e) =>
                p.onConfig({
                  ...p.config,
                  crossFieldPairs: (e.target as HTMLInputElement).checked ? [["informatics", "mathematics"]] : [],
                })
              }
            />
            Allow Math ↔ Informatics if necessary <span class="muted">(ECE only with ECE)</span>
          </label>
          <label class="check">
            <input
              type="checkbox"
              checked={p.config.sameGenderHard}
              onChange={(e) => p.onConfig({ ...p.config, sameGenderHard: (e.target as HTMLInputElement).checked })}
            />
            Same-gender wish as a hard rule <span class="muted">(otherwise a strong wish)</span>
          </label>
          <label>
            If places are short, first{" "}
            <select
              value={p.config.fallbackOrder}
              onChange={(e) => p.onConfig({ ...p.config, fallbackOrder: (e.target as HTMLSelectElement).value as MatchConfig["fallbackOrder"] })}
            >
              <option value="crossFieldFirst">other field (Math↔Informatics), then 2nd mentee</option>
              <option value="secondMenteeFirst">2nd mentee, then other field</option>
            </select>
          </label>
          <label>
            Mentees per mentor{" "}
            <select
              value={String(p.config.maxMenteesPerMentor ?? "")}
              onChange={(e) => {
                const v = (e.target as HTMLSelectElement).value;
                p.onConfig({ ...p.config, maxMenteesPerMentor: v ? Number(v) : null });
              }}
            >
              <option value="">up to the mentor's own limit (1–3), only if necessary</option>
              <option value="2">at most 2</option>
              <option value="1">at most 1</option>
            </select>
          </label>
        </div>
        <details class="weights">
          <summary>Weights (advanced)</summary>
          <div class="weights-grid">
            {WEIGHT_LABELS.map(([k, label, hint]) => (
              <label title={hint}>
                <span>{label}</span>
                <input type="number" min={0} max={200} value={p.config.weights[k]} onChange={(e) => setW(k, Number((e.target as HTMLInputElement).value) || 0)} />
              </label>
            ))}
          </div>
          <button class="link" onClick={() => p.onConfig({ ...p.config, weights: DEFAULT_WEIGHTS })}>Default values</button>
        </details>
      </details>

      <div class="toolbar">
        <div class="tabs">
          {(["all", "informatics", "mathematics", "ece"] as const).map((f) => (
            <button class={cls(filter === f && "active")} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : FIELD_NAME[f]}
            </button>
          ))}
        </div>
        <input class="search" placeholder="Search name or email …" value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
        <div class="tabs">
          <button class={cls(view === "all" && "active")} onClick={() => setView("all")}>All pairs ({p.pairs.length})</button>
          {late && <button class={cls(view === "new" && "active")} onClick={() => setView("new")}>New in this round ({newPairs})</button>}
          <button class={cls(view === "look" && "active", look.size > 0 && "attn")} onClick={() => setView("look")}>
            Needs a look ({look.size})
          </button>
        </div>
        <button onClick={p.onReoptimize} title="Fixed pairs stay, the rest is matched again">
          ↻ Re-optimize the rest{locked > 0 && ` (${locked} pinned stay)`}
        </button>
        <button class="link" onClick={p.onReset} title="Undo all manual changes">Reset</button>
      </div>

      {view === "look" && look.size > 0 && (
        <p class="muted small view-hint">
          These pairs break a wish or a soft rule (orange chips): another field, a same-gender or German wish not met, a mentor
          who arrives 2+ weeks after the mentee, or a mentor over capacity. Often there is no better partner – then keep the
          pair. To change it, click the row.
        </p>
      )}
      <table class="pairs">
        <thead>
          <tr>
            <th>Mentor</th>
            <th>Mentee</th>
            <th class="num">Score</th>
            <th>Why</th>
            <th class="acts-h">Click a row to edit</th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 && (
            <tr>
              <td colSpan={5} class="empty-row">
                {view === "look"
                  ? "Nothing needs a look: all pairs follow the rules and the wishes."
                  : view === "new"
                    ? "No new pairs in this round."
                    : "No pairs."}
                {(filter !== "all" || q) && " (Filter or search is active.)"}
              </td>
            </tr>
          )}
          {shown.map(({ pair, mr, me }, i) => {
            const isFixed = p.fixed.has(pairKey(mr.id, me.id));
            const over = (load.get(mr.id) ?? 0) > capacityOf(mr, p.config);
            const sameMentor = i > 0 && shown[i - 1].mr.id === mr.id;
            const attn = look.get(me.id);
            return (
              <tr
                class={cls("clickable", pair.locked && "locked", isFixed && "fixed", attn && "attn")}
                key={pair.menteeId}
                title={attn ? `Needs a look: ${attn.join(", ")}` : undefined}
                onClick={() => setSelection({ kind: "pair", menteeId: me.id })}
              >
                <td class={cls(sameMentor && "repeat")}>
                  <PersonCell person={mr} round={p.ctx.firstRound[mr.id]} extra={`${load.get(mr.id)}/${mr.capacity} mentees`} warn={over ? "over capacity" : ""} />
                </td>
                <td>
                  <PersonCell person={me} round={p.ctx.firstRound[me.id]} extra={[me.nationality, me.arrivalDate && `arrives ${fmtDate(me.arrivalDate)}`].filter(Boolean).join(" · ")} />
                </td>
                <td class="num">
                  <span class={cls("score", pair.score >= 20 ? "hi" : pair.score < 0 ? "lo" : "")}>{pair.score}</span>
                </td>
                <td class="reasons">
                  {pair.blocker && <span class="chip bad">{blockerText(pair)}</span>}
                  {pair.reasons.map((r) => (
                    <span class={cls("chip", chipClass(r))} title={`${r.points > 0 ? "+" : ""}${r.points} points`}>
                      {reasonText(r)}
                    </span>
                  ))}
                  {!pair.reasons.length && !pair.blocker && <span class="muted small">nothing in common</span>}
                </td>
                <td class="acts" onClick={(e) => e.stopPropagation()}>
                  {isFixed ? (
                    <span class="since" title="Pair from an earlier round. It changes only if somebody leaves the program.">
                      since {roundLabel(p.ctx.fixedPairs.find((f) => f.mentorEmail === mr.id && f.menteeEmail === me.id)?.since ?? 0)}
                    </span>
                  ) : (
                    <button class={cls("icon pin", pair.locked && "on")} title={pair.locked ? "Pinned – stays when re-optimizing. Click to unpin." : "Pin this pair"} onClick={() => p.onToggleLock(me.id)}>
                      📌
                    </button>
                  )}
                  <button class="small-btn" onClick={() => setSelection({ kind: "pair", menteeId: me.id })}>Edit ›</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {openMentees.length > 0 && (
        <div class="card">
          <h3>Mentees without a mentor ({openMentees.length})</h3>
          <table class="pairs open-list">
            <tbody>
              {openMentees
                .filter((m) => visible([m.field], `${fullName(m)} ${m.email}`))
                .map((m) => (
                  <tr class="clickable" onClick={() => setSelection({ kind: "mentee", menteeId: m.id })}>
                    <td class="who"><PersonCell person={m} round={p.ctx.firstRound[m.id]} extra={m.nationality} /></td>
                    <td><Reason r={menteeOpenReason(m, p.mentors, p.pairs, p.forbidden, p.config)} /></td>
                    <td class="acts">
                      <button class="small-btn">Find a mentor ›</button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {freeMentors.length > 0 && (
        <div class="card">
          <h3>Mentors without a mentee ({freeMentors.length})</h3>
          <table class="pairs open-list">
            <tbody>
              {freeMentors
                .filter((m) => visible([m.field], `${fullName(m)} ${m.email}`))
                .map((m) => {
                  const places = capacityOf(m, p.config);
                  return (
                    <tr class="clickable" onClick={() => setSelection({ kind: "mentor", mentorId: m.id })}>
                      <td class="who">
                        <PersonCell person={m} round={p.ctx.firstRound[m.id]} extra={`${places} place${places > 1 ? "s" : ""} free`} />
                      </td>
                      <td><Reason r={mentorOpenReason(m, p.mentees, p.pairs, p.forbidden, p.config)} /></td>
                      <td class="acts">
                        <button class="small-btn">Give a mentee ›</button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {p.ctx.missing.length > 0 && (
        <div class="alert soft">
          <b>{p.ctx.missing.length} people from the memory are missing in the current export.</b> Nothing changes for them:
          their pairs stay, they get no mails, and missing mentors get no new mentees. Check in BayernCollab whether the
          registration was deleted by mistake. If somebody really stops: open the pair (“Edit ›”) and choose “… left the program”.
          <div class="chips">
            {p.ctx.missing.map((m) => (
              <span class="chip" title={m.email}>{m.role === "mentor" ? "Mentor" : "Mentee"} {m.firstName} {m.lastName}</span>
            ))}
          </div>
        </div>
      )}

      {withdrawnPeople.length > 0 && (
        <div class="card">
          <h3>Withdrawn ({withdrawnPeople.length})</h3>
          <p class="muted small">These people are not matched. Their partners get a new partner in this round, or an info mail.</p>
          <div class="chips">
            {withdrawnPeople.map((x) => (
              <span class="chip bad" title={x.email}>
                {x.role === "mentor" ? "Mentor" : "Mentee"} {fullName(x)}
                <button class="chip-x text" onClick={() => p.onReactivate(x.id)}>take back in</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Stays at the bottom of the window while the list scrolls by. */}
      <div class="action-bar">
        <span class="muted small">
          <b>{stats.matched}/{stats.mentees}</b> mentees with a mentor
          {look.size > 0 && (
            <>
              {" · "}
              <button class="link small warn-link" onClick={() => setView("look")}>{look.size} need a look</button>
            </>
          )}
          {locked > 0 && ` · ${locked} pinned`}
        </span>
        <button class="primary" onClick={p.onNext}>Continue to mails & result →</button>
      </div>

      {selection && (
        <PairPanel
          selection={selection}
          mentors={p.mentors}
          mentees={p.mentees}
          pairs={p.pairs}
          fixed={p.fixed}
          forbidden={p.forbidden}
          config={p.config}
          ctx={p.ctx}
          load={load}
          onClose={() => setSelection(null)}
          onAssign={(menteeId, mentorId) => {
            p.onAssign(menteeId, mentorId);
            setSelection({ kind: "pair", menteeId });
          }}
          onSetMentee={(mentorId, newMenteeId, replaceId) => {
            p.onSetMentee(mentorId, newMenteeId, replaceId);
            setSelection({ kind: "pair", menteeId: newMenteeId });
          }}
          onUnassign={(menteeId) => {
            p.onUnassign(menteeId);
            setSelection(null);
          }}
          onToggleLock={p.onToggleLock}
          onWithdraw={(id) => {
            p.onWithdraw(id);
            setSelection(null);
          }}
        />
      )}
    </section>
  );
}

function Stat({ value, label, good, warn, onClick }: { value: string | number; label: string; good?: boolean; warn?: boolean; onClick?: () => void }) {
  return (
    <div class={cls("stat", good && "good", warn && "warn", onClick && "clickable")} onClick={onClick} role={onClick ? "button" : undefined}>
      <div class="v">{value}</div>
      <div class="l">{label}</div>
    </div>
  );
}

function Reason({ r }: { r: OpenReason }) {
  return <span class={cls("open-reason", r.actionable && "actionable")}>{r.actionable ? "→ " : ""}{r.text}</span>;
}

function PersonCell({ person, extra, warn, round }: { person: Mentor | Mentee; extra?: string; warn?: string; round?: number }) {
  return (
    <div class="person">
      <div class="name">
        {fullName(person)}
        {person.comments && (
          <span class="comment" title={person.comments}>💬</span>
        )}
        {person.wantsSameGender && <span class="tag" title={`Wants a ${person.role === "mentee" ? "mentor" : "mentee"} of the same gender`}>♀♂</span>}
        {person.role === "mentee" && person.wantsGermanSpeaker && <span class="tag" title="Wants a German-speaking mentor">DE</span>}
        {(round ?? 0) > 0 && <span class="tag late" title="Registered after the main round">{roundLabel(round!)}</span>}
      </div>
      <div class="sub">
        {fieldName(person.field)}
        {person.studyProgram && ` · ${person.studyProgram}`}
      </div>
      {extra && <div class="sub">{extra}</div>}
      {warn && <div class="sub warn">{warn}</div>}
    </div>
  );
}
