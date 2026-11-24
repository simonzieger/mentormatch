import { useMemo, useState } from "preact/hooks";
import { candidatesFor, capacityOf, computeStats } from "../engine/match";
import { DEFAULT_WEIGHTS, type Field, type MatchConfig, type Mentee, type Mentor, type Pair, type Weights } from "../engine/types";
import { blockerText, FIELD_NAME, fieldName, fmtDate, fullName, isWarning, reasonText, unmatchedText } from "../io/format";
import { pairKey } from "../engine/match";
import { roundLabel, type RoundContext } from "../io/rounds";
import { cls } from "./util";

interface Props {
  mentors: Mentor[];
  mentees: Mentee[];
  pairs: Pair[];
  forbidden: Set<string>;
  config: MatchConfig;
  onConfig: (c: MatchConfig) => void;
  onAssign: (menteeId: string, mentorId: string) => void;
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
  const late = p.ctx.roundIndex > 0;
  const [onlyNew, setOnlyNew] = useState(late);
  const newPairs = p.pairs.filter((x) => !p.fixed.has(pairKey(x.mentorId, x.menteeId))).length;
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

  const unmatchedReason = (m: Mentee) => {
    const free = candidatesFor(m, p.mentors, p.config).some(
      (c) => c.score.compatible && !p.forbidden.has(`${c.mentor.id}|${m.id}`),
    );
    return unmatchedText(free ? "allMentorsFull" : "noCompatibleMentor");
  };

  const setW = (k: keyof Weights, v: number) => p.onConfig({ ...p.config, weights: { ...p.config.weights, [k]: v } });
  const locked = p.pairs.filter((x) => x.locked).length;

  return (
    <section class="step">
      <div class="stats">
        {late && <Stat value={newPairs} label={`new pairs (${roundLabel(p.ctx.roundIndex)})`} good={newPairs > 0} />}
        <Stat value={`${stats.matched}/${stats.mentees}`} label="mentees with a mentor" good={stats.matched === stats.mentees} />
        <Stat value={stats.crossField} label="other field (Math↔Informatics)" warn={stats.crossField > 0} />
        <Stat value={stats.mentorsWithSeveral} label="mentors with several mentees" />
        <Stat value={freeMentors.length} label="mentors without mentee" />
        <Stat value={stats.averageScore} label="average score" />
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
        {late && (
          <label class="check small">
            <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew((e.target as HTMLInputElement).checked)} />
            only new pairs
          </label>
        )}
        <button onClick={p.onReoptimize} title="Fixed pairs stay, the rest is matched again">
          ↻ Re-optimize the rest{locked > 0 && ` (${locked} fixed)`}
        </button>
        <button class="link" onClick={p.onReset} title="Undo all manual changes">Reset</button>
      </div>

      <table class="pairs">
        <thead>
          <tr>
            <th>Mentor</th>
            <th>Mentee</th>
            <th class="num">Score</th>
            <th>Why</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {p.pairs.map((pair) => {
            const mr = mentorById.get(pair.mentorId);
            const me = menteeById.get(pair.menteeId);
            if (!mr || !me) return null;
            if (!visible([mr.field, me.field], `${fullName(mr)} ${mr.email} ${fullName(me)} ${me.email}`)) return null;
            const isFixed = p.fixed.has(pairKey(mr.id, me.id));
            if (onlyNew && isFixed) return null;
            const over = (load.get(mr.id) ?? 0) > capacityOf(mr, p.config);
            return (
              <tr class={cls(pair.locked && "locked", isFixed && "fixed")} key={pair.menteeId}>
                <td>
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
                    <span class={cls("chip", isWarning(r) ? "bad" : "good")} title={`${r.points > 0 ? "+" : ""}${r.points} points`}>
                      {reasonText(r)}
                    </span>
                  ))}
                  {!pair.reasons.length && !pair.blocker && <span class="muted small">nothing in common</span>}
                </td>
                <td class="acts">
                  {isFixed ? (
                    <span class="since" title="Pair from an earlier round. It changes only through a withdrawal.">
                      since {roundLabel(p.ctx.fixedPairs.find((f) => f.mentorEmail === mr.id && f.menteeEmail === me.id)?.since ?? 0)}
                    </span>
                  ) : (
                    <>
                      <MentorPicker mentee={me} current={mr.id} {...p} load={load} />
                      <button class={cls("icon", pair.locked && "on")} title={pair.locked ? "Fixed – stays when re-optimizing" : "Fix this pair"} onClick={() => p.onToggleLock(me.id)}>
                        📌
                      </button>
                      <button class="icon" title="Release pair (it is not suggested again)" onClick={() => p.onUnassign(me.id)}>
                        ✕
                      </button>
                    </>
                  )}
                  <WithdrawMenu ids={[[mr.id, `Mentor ${fullName(mr)}`], [me.id, `Mentee ${fullName(me)}`]]} onWithdraw={p.onWithdraw} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {openMentees.length > 0 && (
        <div class="card">
          <h3>Mentees without a mentor ({openMentees.length})</h3>
          <table class="pairs">
            <tbody>
              {openMentees
                .filter((m) => visible([m.field], `${fullName(m)} ${m.email}`))
                .map((m) => (
                  <tr>
                    <td><PersonCell person={m} round={p.ctx.firstRound[m.id]} extra={m.nationality} /></td>
                    <td class="muted">{unmatchedReason(m)}</td>
                    <td class="acts">
                      <MentorPicker mentee={m} current="" {...p} load={load} />
                      <WithdrawMenu ids={[[m.id, `Mentee ${fullName(m)}`]]} onWithdraw={p.onWithdraw} />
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
          <div class="chips">
            {freeMentors
              .filter((m) => visible([m.field], `${fullName(m)} ${m.email}`))
              .map((m) => (
                <span class="chip" title={m.email}>
                  {fullName(m)} · {fieldName(m.field)}
                  {(p.ctx.firstRound[m.id] ?? 0) > 0 && ` · ${roundLabel(p.ctx.firstRound[m.id])}`}
                  <button class="chip-x" title="Withdrew" onClick={() => p.onWithdraw(m.id)}>×</button>
                </span>
              ))}
          </div>
        </div>
      )}

      {p.ctx.missing.length > 0 && (
        <div class="alert soft">
          <b>{p.ctx.missing.length} people from the memory are missing in the current export.</b> Nothing changes for them:
          their pairs stay, they get no mails, and missing mentors get no new mentees. Check in BayernCollab whether the
          registration was deleted by mistake. If somebody really stops: choose “Withdrawal…” in the table.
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
                <button class="chip-x" title="Take back in" onClick={() => p.onReactivate(x.id)}>↺</button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div class="actions">
        <button class="primary" onClick={p.onNext}>Continue to mails & result →</button>
      </div>
    </section>
  );
}

function Stat({ value, label, good, warn }: { value: string | number; label: string; good?: boolean; warn?: boolean }) {
  return (
    <div class={cls("stat", good && "good", warn && "warn")}>
      <div class="v">{value}</div>
      <div class="l">{label}</div>
    </div>
  );
}

function WithdrawMenu({ ids, onWithdraw }: { ids: [string, string][]; onWithdraw: (id: string) => void }) {
  return (
    <select
      class="withdraw"
      title="Somebody withdrew"
      value=""
      onChange={(e) => {
        const v = (e.target as HTMLSelectElement).value;
        (e.target as HTMLSelectElement).value = "";
        if (v) onWithdraw(v);
      }}
    >
      <option value="">Withdrawal…</option>
      {ids.map(([id, label]) => (
        <option value={id}>{label} withdrew</option>
      ))}
    </select>
  );
}

function PersonCell({ person, extra, warn, round }: { person: Mentor | Mentee; extra?: string; warn?: string; round?: number }) {
  return (
    <div class="person">
      <div class="name">
        {fullName(person)}
        {person.comments && (
          <span class="comment" title={person.comments}>💬</span>
        )}
        {person.role === "mentee" && person.wantsSameGender && <span class="tag" title="Wants a mentor of the same gender">♀♂</span>}
        {person.role === "mentee" && person.wantsGermanSpeaker && <span class="tag" title="Wants a German-speaking mentor">DE</span>}
        {(round ?? 0) > 0 && <span class="tag late" title="Registered after the main round">{roundLabel(round!)}</span>}
      </div>
      <div class="sub">
        {fieldName(person.field)} · {person.studyProgram || "–"}
      </div>
      {extra && <div class="sub">{extra}</div>}
      {warn && <div class="sub warn">{warn}</div>}
    </div>
  );
}

function MentorPicker(p: Props & { mentee: Mentee; current: string; load: Map<string, number> }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button class="small-btn" onClick={() => setOpen(true)}>
        {p.current ? "Change" : "Assign"}
      </button>
    );
  }
  const options = candidatesFor(p.mentee, p.mentors, p.config);
  return (
    <select
      autoFocus
      value={p.current}
      onBlur={() => setOpen(false)}
      onChange={(e) => {
        const v = (e.target as HTMLSelectElement).value;
        setOpen(false);
        if (v && v !== p.current) p.onAssign(p.mentee.id, v);
      }}
    >
      <option value="">Choose a mentor …</option>
      {options.map(({ mentor, score }) => {
        const used = p.load.get(mentor.id) ?? 0;
        const full = used >= capacityOf(mentor, p.config);
        const tag = !score.compatible ? "✗ does not fit" : `${score.score} pts`;
        return (
          <option value={mentor.id}>
            {fullName(mentor)} · {fieldName(mentor.field)} · {tag} · {used}/{mentor.capacity}{full ? " full" : ""}
          </option>
        );
      })}
    </select>
  );
}
