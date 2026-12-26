/**
 * Step "Matching": the pairs on the left, the selected pair on the right (like Mail or the Finder).
 * Pairs with a problem can be checked one after the other ("Review").
 */
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { capacityOf, computeStats, pairKey } from "../engine/match";
import type { Field, MatchConfig, Mentee, Mentor, Pair } from "../engine/types";
import { FIELD_NAME, fieldName, fullName, inCommon } from "../io/format";
import { roundLabel, type RoundContext } from "../io/rounds";
import { menteeOpenReason, mentorOpenReason, type OpenReason } from "../io/openReasons";
import { pairsNeedingLook } from "../io/attention";
import { Icon } from "./icons";
import { Fit, Menu, Note, PageHead, Segmented } from "./kit";
import { PairPanel, type Selection } from "./PairPanel";
import { RulesSheet } from "./RulesSheet";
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
  /** Pairs (pairKey) a person has looked at and kept, or chosen by hand. */
  checked: Set<string>;
  onKeep: (menteeId: string) => void;
  onAllChecked: () => void;
  /** Name of the change that undo or redo would touch; nothing = not possible. */
  undo?: string;
  onUndo: () => void;
  redo?: string;
  onRedo: () => void;
  /** After undo or redo: show this person. */
  jump: { id: string; n: number } | null;
  /** Pairs from earlier rounds: fixed, cannot be changed here. */
  fixed: Set<string>;
  ctx: RoundContext;
  allMentors: Mentor[];
  allMentees: Mentee[];
  onWithdraw: (id: string) => void;
  onReactivate: (id: string) => void;
}

type View = "all" | "new" | "look" | "open" | "left";
type SortKey = "mentor" | "mentee" | "fit";
const people = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const byName = (a: Mentor | Mentee, b: Mentor | Mentee) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName);

export function MatchStep(p: Props) {
  const late = p.ctx.roundIndex > 0;
  const [view, setView] = useState<View>(late ? "new" : "all");
  const [filter, setFilter] = useState<Field | "all">("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; up: boolean } | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  /** The pairs of the current review, in order. They stay in place while pairs are kept or changed. */
  const [review, setReview] = useState<string[] | null>(null);
  const [rules, setRules] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const isFixed = (x: Pair) => p.fixed.has(pairKey(x.mentorId, x.menteeId));
  const newPairs = p.pairs.filter((x) => !isFixed(x)).length;
  // Pairs of earlier rounds were decided and mailed already: only this round's pairs can need a look.
  const lookAll = useMemo(() => {
    const all = pairsNeedingLook(p.pairs, p.mentors, p.config);
    const old = new Set(p.pairs.filter(isFixed).map((x) => x.menteeId));
    return new Map([...all].filter(([id]) => !old.has(id)));
  }, [p.pairs, p.mentors, p.config, p.fixed]);
  const look = useMemo(() => {
    const done = new Set(p.pairs.filter((x) => p.checked.has(pairKey(x.mentorId, x.menteeId))).map((x) => x.menteeId));
    return new Map([...lookAll].filter(([id]) => !done.has(id)));
  }, [lookAll, p.pairs, p.checked]);

  const withdrawn = [...p.allMentors, ...p.allMentees].filter((x) => p.ctx.withdrawn.has(x.id));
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
  const filtered = filter !== "all" || !!q;
  const visible = (fields: (Field | null)[], text: string) =>
    (filter === "all" || fields.includes(filter)) && (!q || text.toLowerCase().includes(q));

  const shown = p.pairs.flatMap((pair) => {
    const mr = mentorById.get(pair.mentorId);
    const me = menteeById.get(pair.menteeId);
    if (!mr || !me) return [];
    if (!visible([mr.field, me.field], `${fullName(mr)} ${mr.email} ${fullName(me)} ${me.email}`)) return [];
    if (view === "new" && isFixed(pair)) return [];
    if (view === "look" && !look.has(me.id)) return [];
    return [{ pair, mr, me }];
  });
  if (sort) {
    const dir = sort.up ? 1 : -1;
    shown.sort((a, b) => dir * (sort.key === "mentor" ? byName(a.mr, b.mr) : sort.key === "mentee" ? byName(a.me, b.me) : a.pair.score - b.pair.score));
  }
  const clickSort = (key: SortKey) =>
    setSort(sort?.key !== key ? { key, up: true } : sort.up ? { key, up: false } : null);

  const show = (v: View) => {
    setView(v);
    setReview(null);
    setSelection(null);
  };

  // ---------------------------------------------------------------- review, one pair after the other
  const startReview = () => {
    const ids = p.pairs.filter((x) => look.has(x.menteeId)).map((x) => x.menteeId);
    if (!ids.length) return;
    setView("all");
    setQuery("");
    setFilter("all");
    setReview(ids);
    setSelection({ kind: "pair", menteeId: ids[0] });
  };
  /** Goes to the next pair that is still open; `doneId` was just decided. */
  const advance = (doneId: string) => {
    if (!review) return;
    const i = review.indexOf(doneId);
    const next = [...review.slice(i + 1), ...review.slice(0, i)].find((id) => look.has(id) && id !== doneId);
    if (next) return setSelection({ kind: "pair", menteeId: next });
    // A swap can leave another pair with a problem: it joins the review.
    const added = [...look.keys()].find((id) => id !== doneId && !review.includes(id));
    if (added) {
      setReview([...review, added]);
      return setSelection({ kind: "pair", menteeId: added });
    }
    setReview(null);
    setSelection(null);
    p.onAllChecked();
  };
  const reviewAt = review && selection?.kind === "pair" ? review.indexOf(selection.menteeId) : -1;
  const reviewInfo =
    review && reviewAt >= 0
      ? {
          at: reviewAt + 1,
          of: review.length,
          open: look.has(review[reviewAt]),
          onStep: (d: 1 | -1) => setSelection({ kind: "pair", menteeId: review[(reviewAt + d + review.length) % review.length] }),
          onKeep: () => {
            p.onKeep(review[reviewAt]);
            advance(review[reviewAt]);
          },
          onNext: () => advance(review[reviewAt]),
          onEnd: () => {
            setReview(null);
            setSelection(null);
          },
        }
      : null;

  // Undo and redo show the place of the change.
  const jumped = useRef(p.jump?.n); // an undo from before this screen was opened does not count
  useEffect(() => {
    if (!p.jump || p.jump.n === jumped.current) return;
    jumped.current = p.jump.n;
    if (!p.jump.id || (review && !review.includes(p.jump.id))) return;
    const { id } = p.jump;
    const pair = p.pairs.find((x) => x.menteeId === id) ?? p.pairs.find((x) => x.mentorId === id);
    if (pair) {
      if (view !== "all" && (view !== "new" || isFixed(pair))) setView("all");
      setSelection({ kind: "pair", menteeId: pair.menteeId });
    } else if (menteeById.has(id) || mentorById.has(id)) {
      setView("open");
      setSelection(menteeById.has(id) ? { kind: "mentee", menteeId: id } : { kind: "mentor", mentorId: id });
    } else setSelection(null);
  }, [p.jump]);

  // The selected row is always visible in the list. If the keyboard is in the list, it moves along.
  const selectedId = selection ? (selection.kind === "mentor" ? selection.mentorId : selection.menteeId) : "";
  useEffect(() => {
    const row = selectedId ? listRef.current?.querySelector<HTMLElement>("[data-selected]") : null;
    row?.scrollIntoView({ block: "nearest" });
    if (row && listRef.current!.contains(document.activeElement)) row.focus({ preventScroll: true });
  }, [selectedId, view]);

  // Arrow keys move through the list, Esc closes the details.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (document.querySelector("dialog[open]") || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
      if (e.key === "Escape") {
        setReview(null);
        return setSelection(null);
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const d = e.key === "ArrowDown" ? 1 : -1;
      const rows: Selection[] =
        view === "open"
          ? [
              ...openMentees.filter((m) => visible([m.field], `${fullName(m)} ${m.email}`)).map((m): Selection => ({ kind: "mentee", menteeId: m.id })),
              ...freeMentors.filter((m) => visible([m.field], `${fullName(m)} ${m.email}`)).map((m): Selection => ({ kind: "mentor", mentorId: m.id })),
            ]
          : view === "left" ? [] : shown.map((x): Selection => ({ kind: "pair", menteeId: x.me.id }));
      if (!rows.length) return;
      e.preventDefault();
      if (reviewInfo) return reviewInfo.onStep(d as 1 | -1);
      const at = rows.findIndex((r) => (r.kind === "mentor" ? r.mentorId : r.menteeId) === selectedId);
      setSelection(rows[Math.min(rows.length - 1, Math.max(0, at < 0 ? 0 : at + d))]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const facts = [
    openMentees.length > 0 && `${people(openMentees.length, "mentee")} and ${people(freeMentors.length, "mentor")} are without a match.`,
    openMentees.length === 0 && freeMentors.length > 0 && `${people(freeMentors.length, "mentor has", "mentors have")} no mentee.`,
    stats.mentorsWithSeveral > 0 && `${people(stats.mentorsWithSeveral, "mentor has", "mentors have")} more than one mentee.`,
    stats.crossField > 0 && `${people(stats.crossField, "pair combines", "pairs combine")} Mathematics and Informatics.`,
  ].filter(Boolean);

  // A plain function, not a component: so the button keeps the keyboard focus after a click.
  const th = (k: SortKey, label: string, c?: string) => (
    <th class={c} aria-sort={sort?.key === k ? (sort.up ? "ascending" : "descending") : "none"}>
      <button onClick={() => clickSort(k)} title="Click to sort">
        {label}
        {sort?.key === k && <span class={cls("sort", sort.up && "up")}><Icon name="down" size={12} /></span>}
      </button>
    </th>
  );

  return (
    <div class="page wide">
      <PageHead
        title={
          late
            ? newPairs > 0 ? `${people(newPairs, "new pair")} in this round` : "No new pairs in this round"
            : `${stats.matched} of ${stats.mentees} mentees have a mentor`
        }
      >
        {late && `${stats.matched} of ${stats.mentees} mentees have a mentor now. `}
        {facts.join(" ")}
      </PageHead>

      {!review && look.size > 0 && (
        <div class="review-call">
          <Icon name="warn" size={22} />
          <div>
            <b>{people(look.size, "pair needs", "pairs need")} a look</b>
            <span>For example, a wish is not met or the mentor arrives late. Often there is no better partner, and you can keep the pair.</span>
          </div>
          <button class="primary" onClick={startReview}>Review</button>
        </div>
      )}
      {!review && look.size === 0 && lookAll.size > 0 && (
        <div class="review-call done">
          <Icon name="checkCircle" size={22} />
          <div><b>All pairs are checked</b><span>You kept or changed every pair with a problem.</span></div>
        </div>
      )}
      {p.ctx.missing.length > 0 && (
        <details class="disclosure">
          <summary>{people(p.ctx.missing.length, "person", "people")} from the result Excel {p.ctx.missing.length === 1 ? "is" : "are"} missing in the export</summary>
          <p>
            Nothing changes for them: their pairs stay, they get no mails, and missing mentors get no new mentees. Check in BayernCollab
            whether the registration was deleted by mistake. If somebody really stops, open the pair and choose “… left the program”.
          </p>
          <ul>{p.ctx.missing.map((m) => <li>{m.role === "mentor" ? "Mentor" : "Mentee"} {m.firstName} {m.lastName} ({m.email})</li>)}</ul>
        </details>
      )}

      <div class="listbar">
        <Segmented<View>
          label="What to show"
          value={view}
          onChange={show}
          options={[
            ...(late ? [{ value: "new" as const, label: "New pairs", count: newPairs }] : []),
            { value: "all", label: "All pairs", count: p.pairs.length },
            ...(look.size > 0 ? [{ value: "look" as const, label: "Needs a look", count: look.size, tone: "warn" as const }] : []),
            { value: "open", label: "Without a match", count: openMentees.length + freeMentors.length },
            ...(withdrawn.length ? [{ value: "left" as const, label: "Left the program", count: withdrawn.length }] : []),
          ]}
        />
        <span class="grow" />
        <label class="search">
          <Icon name="search" size={16} />
          <input type="search" placeholder="Name or email" aria-label="Search name or email" value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
        </label>
        <select aria-label="Program" value={filter} onChange={(e) => setFilter((e.target as HTMLSelectElement).value as Field | "all")}>
          <option value="all">All programs</option>
          {(Object.keys(FIELD_NAME) as Field[]).map((f) => <option value={f}>{FIELD_NAME[f]}</option>)}
        </select>
        <button onClick={() => setRules(true)}>Rules…</button>
        <button class="icon-btn" disabled={!p.undo} onClick={p.onUndo} title={p.undo ? `Undo: ${p.undo}` : "Nothing to undo"} aria-label="Undo"><Icon name="undo" /></button>
        <Menu label="More actions">
          <button disabled={!p.redo} onClick={p.onRedo}>Redo{p.redo && `: ${p.redo}`}</button>
          <button onClick={p.onReoptimize} title="Pinned pairs stay, the rest is matched again">Match again, keep pinned pairs</button>
          <button onClick={p.onReset}>Remove all my changes</button>
        </Menu>
      </div>

      <div class="split">
        <div ref={listRef}>
          {(view === "all" || view === "new" || view === "look") && (
            <div class="group">
              <table class="pairs" role="grid" aria-label="Pairs">
                <thead>
                  <tr>
                    {th("mentor", "Mentor")}
                    {th("mentee", "Mentee")}
                    <th class="common">In common</th>
                    {th("fit", "Fit", "fit-col")}
                    <th class="state"><span class="sr">State</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.length === 0 && (
                    <tr class="empty-row">
                      <td colSpan={5}>
                        {filtered ? "Nobody fits the search or the program." : view === "new" ? "No new pairs in this round." : view === "look" ? "Nothing left to check." : "No pairs."}
                        {filtered && <> <button class="link" onClick={() => { setQuery(""); setFilter("all"); }}>Show all</button></>}
                      </td>
                    </tr>
                  )}
                  {shown.map(({ pair, mr, me }, i) => {
                    const attn = look.get(me.id);
                    const fix = isFixed(pair);
                    const n = load.get(mr.id) ?? 0;
                    const sel = selection?.kind === "pair" && selection.menteeId === me.id;
                    const pick = () => {
                      if (review && !review.includes(me.id)) setReview(null);
                      setSelection({ kind: "pair", menteeId: me.id });
                    };
                    return (
                      <tr key={pair.menteeId} class={cls(fix && "fixed", attn && "attn", sel && "selected")} aria-selected={sel} data-selected={sel || undefined}
                        tabIndex={sel || (i === 0 && !shown.some((x) => x.me.id === selectedId)) ? 0 : -1}
                        onClick={pick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}
                      >
                        <td class={cls(!sort && i > 0 && shown[i - 1].mr.id === mr.id && "repeat")}>
                          <Person person={mr} round={p.ctx.firstRound[mr.id]} sub={[fieldName(mr.field), (n > 1 || n > capacityOf(mr, p.config)) && `${n} mentees`]} />
                        </td>
                        <td><Person person={me} round={p.ctx.firstRound[me.id]} sub={[fieldName(me.field), me.nationality]} /></td>
                        <td class="common">
                          {inCommon(pair.reasons) || (!attn && <span class="muted">–</span>)}
                          {attn && <span class="attn-text"><Icon name="warn" size={14} /> {attn.join(", ")}</span>}
                        </td>
                        <td class="fit-col"><Fit score={pair.score} /></td>
                        <td class="state">
                          {fix ? (
                            <span title={`Pair since the ${roundLabel(p.ctx.fixedPairs.find((f) => f.mentorEmail === mr.id && f.menteeEmail === me.id)?.since ?? 0).toLowerCase()}. It changes only if somebody leaves.`}><Icon name="lock" size={16} title="Pair from an earlier round" /></span>
                          ) : (
                            pair.locked && <span class="pinned" title="Pinned: stays when you match again"><Icon name="pin" size={16} title="Pinned" /></span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {view === "open" && (
            <>
              <OpenList
                title="Mentees without a mentor" empty="Every mentee has a mentor."
                people={openMentees.filter((m) => visible([m.field], `${fullName(m)} ${m.email}`))} total={openMentees.length}
                selectedId={selectedId} firstRound={p.ctx.firstRound}
                sub={(m) => [fieldName(m.field), m.nationality]}
                reason={(m) => menteeOpenReason(m as Mentee, p.mentors, p.pairs, p.forbidden, p.config)}
                onSelect={(m) => setSelection({ kind: "mentee", menteeId: m.id })}
              />
              <OpenList
                title="Mentors without a mentee" empty="Every mentor has a mentee."
                people={freeMentors.filter((m) => visible([m.field], `${fullName(m)} ${m.email}`))} total={freeMentors.length}
                selectedId={selectedId} firstRound={p.ctx.firstRound}
                sub={(m) => [fieldName(m.field), people(capacityOf(m as Mentor, p.config), "place")]}
                reason={(m) => mentorOpenReason(m as Mentor, p.mentees, p.pairs, p.forbidden, p.config)}
                onSelect={(m) => setSelection({ kind: "mentor", mentorId: m.id })}
              />
            </>
          )}

          {view === "left" && (
            <>
              <div class="group">
                {!withdrawn.length && <div class="row"><span class="row-sub">Nobody left the program.</span></div>}
                {withdrawn.map((x) => (
                  <div class="row">
                    <span class="row-text">
                      <span class="row-title">{fullName(x)}</span>
                      <span class="row-sub">{x.role === "mentor" ? "Mentor" : "Mentee"}, {x.email}</span>
                    </span>
                    <button onClick={() => p.onReactivate(x.id)}>Take back in</button>
                  </div>
                ))}
              </div>
              <p class="group-foot">They are not matched. Their partners get a new partner in this round, or an info mail.</p>
            </>
          )}
        </div>

        <aside class={cls("inspector", selection && "open")}>
          {selection ? (
            <PairPanel
              key={`${selection.kind}:${selectedId}`}
              selection={selection}
              review={reviewInfo}
              attention={selection.kind === "pair" ? lookAll.get(selection.menteeId) : undefined}
              mentors={p.mentors}
              mentees={p.mentees}
              pairs={p.pairs}
              fixed={p.fixed}
              forbidden={p.forbidden}
              config={p.config}
              ctx={p.ctx}
              load={load}
              onClose={() => {
                setReview(null);
                setSelection(null);
              }}
              onAssign={(menteeId, mentorId) => {
                p.onAssign(menteeId, mentorId);
                if (view === "open") setView("all");
                setSelection({ kind: "pair", menteeId });
              }}
              onSetMentee={(mentorId, newMenteeId, replaceId) => {
                p.onSetMentee(mentorId, newMenteeId, replaceId);
                if (view === "open") setView("all");
                if (review && !review.includes(newMenteeId)) setReview(review.map((id) => (id === replaceId ? newMenteeId : id)));
                setSelection({ kind: "pair", menteeId: newMenteeId });
              }}
              onUnassign={(menteeId) => {
                p.onUnassign(menteeId);
                if (review) advance(menteeId);
                else setSelection(null);
              }}
              onToggleLock={p.onToggleLock}
              onWithdraw={(id) => {
                p.onWithdraw(id);
                setReview(null);
                setSelection(null);
              }}
            />
          ) : (
            <div class="inspector-empty">
              <Icon name="pair" size={30} />
              <p>{view === "open" ? "Select a person to find a partner." : "Select a pair to see both people, why they fit, and to change it."}</p>
            </div>
          )}
        </aside>
      </div>

      {rules && <RulesSheet config={p.config} onConfig={p.onConfig} onClose={() => setRules(false)} />}
    </div>
  );
}

function Person({ person, sub, round }: { person: Mentor | Mentee; sub: (string | false | null | undefined)[]; round?: number }) {
  return (
    <div class="person">
      <div class="name">
        {fullName(person)}
        {person.comments && <span class="comment" title={person.comments}><Icon name="comment" size={14} title="Has a comment" /></span>}
        {(round ?? 0) > 0 && <span class="tag" title="Registered after the main round">{roundLabel(round!)}</span>}
      </div>
      <div class="sub">{sub.filter(Boolean).join(", ")}</div>
    </div>
  );
}

function OpenList(p: {
  title: string;
  empty: string;
  people: (Mentor | Mentee)[];
  total: number;
  selectedId: string;
  firstRound: Record<string, number>;
  sub: (m: Mentor | Mentee) => (string | false | null | undefined)[];
  reason: (m: Mentor | Mentee) => OpenReason;
  onSelect: (m: Mentor | Mentee) => void;
}) {
  return (
    <section class="group-wrap open-list">
      <div class="group-head"><h2>{p.title} <span class="count">{p.total}</span></h2></div>
      <div class="group">
        {!p.people.length && <div class="row"><span class="row-sub">{p.total ? "Nobody fits the search or the program." : p.empty}</span></div>}
        {p.people.map((m) => {
          const r = p.reason(m);
          const sel = p.selectedId === m.id;
          return (
            <button class={cls("row nav", sel && "selected")} aria-current={sel || undefined} data-selected={sel || undefined} onClick={() => p.onSelect(m)}>
              <span class="row-text"><Person person={m} round={p.firstRound[m.id]} sub={p.sub(m)} /></span>
              <span class={cls("open-reason", r.actionable && "actionable")}>{r.text}</span>
              <Icon name="forward" size={16} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
