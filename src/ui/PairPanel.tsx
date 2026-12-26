/**
 * Details of the selected pair (or of one open person), next to the list.
 * Both people side by side, what they share, and every manual change with its effect in plain words.
 */
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { candidatesFor, candidatesForMentor, capacityOf, pairKey } from "../engine/match";
import { planMenteeChange } from "../io/manual";
import type { MatchConfig, Mentee, Mentor, Pair } from "../engine/types";
import { fieldName, fmtDate, fullName, inCommon, isMinor, isWarning, reasonText, shortHobby } from "../io/format";
import { roundLabel, type RoundContext } from "../io/rounds";
import { Icon } from "./icons";
import { Confirm, Fit, Menu, Segmented } from "./kit";
import { cls } from "./util";

export type Selection = { kind: "pair" | "mentee"; menteeId: string } | { kind: "mentor"; mentorId: string };

interface Props {
  selection: Selection;
  /** Set while the pairs that need a look are checked one after the other. */
  review: { at: number; of: number; open: boolean; onStep: (d: 1 | -1) => void; onKeep: () => void; onNext: () => void; onEnd: () => void } | null;
  /** Why this pair needs a look. */
  attention?: string[];
  mentors: Mentor[];
  mentees: Mentee[];
  pairs: Pair[];
  fixed: Set<string>;
  forbidden: Set<string>;
  config: MatchConfig;
  ctx: RoundContext;
  load: Map<string, number>;
  onClose: () => void;
  onAssign: (menteeId: string, mentorId: string) => void;
  onSetMentee: (mentorId: string, newMenteeId: string, replaceMenteeId: string | null) => void;
  onUnassign: (menteeId: string) => void;
  onToggleLock: (menteeId: string) => void;
  onWithdraw: (id: string) => void;
}

export function PairPanel(p: Props) {
  const [change, setChange] = useState<"mentor" | "mentee" | null>(null);
  // In the review, the main button has the focus: Return keeps the pair and goes to the next one.
  const main = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => main.current?.focus({ preventScroll: true }), [p.review?.open]);
  const [leaving, setLeaving] = useState<Mentor | Mentee | null>(null);

  const sel = p.selection;
  const mentee = sel.kind !== "mentor" ? p.mentees.find((m) => m.id === sel.menteeId) : undefined;
  const pair = mentee ? p.pairs.find((x) => x.menteeId === mentee.id) : undefined;
  const mentor =
    sel.kind === "mentor" ? p.mentors.find((m) => m.id === sel.mentorId) : pair ? p.mentors.find((m) => m.id === pair.mentorId) : undefined;
  const isFixed = !!pair && p.fixed.has(pairKey(pair.mentorId, pair.menteeId));
  const since = isFixed ? p.ctx.fixedPairs.find((f) => f.mentorEmail === pair!.mentorId && f.menteeEmail === pair!.menteeId)?.since ?? 0 : null;
  const title = pair ? "Pair" : mentee ? "Mentee without a mentor" : "Mentor without a mentee";
  const toggle = (w: "mentor" | "mentee") => setChange(change === w ? null : w);

  const mentorChooser = mentee && (
    <MentorChooser
      mentee={mentee}
      current={pair?.mentorId ?? ""}
      mentors={p.mentors}
      config={p.config}
      load={p.load}
      forbidden={p.forbidden}
      onChoose={(id) => {
        setChange(null);
        p.onAssign(mentee.id, id);
      }}
    />
  );

  return (
    <div class="panel" role="region" aria-label={title}>
      <div class="panel-head">
        {p.review ? (
          <>
            <h2>Pair {p.review.at} of {p.review.of}</h2>
            <button class="icon-btn" title="Previous pair" aria-label="Previous pair" onClick={() => p.review!.onStep(-1)}><Icon name="back" /></button>
            <button class="icon-btn" title="Next pair" aria-label="Next pair" onClick={() => p.review!.onStep(1)}><Icon name="forward" /></button>
          </>
        ) : (
          <h2>{title}</h2>
        )}
        {pair && !isFixed && (
          <button class={cls("icon-btn", pair.locked && "on")} aria-pressed={pair.locked} aria-label="Pin this pair" onClick={() => p.onToggleLock(pair.menteeId)} title={pair.locked ? "Pinned: stays when you match again. Click to unpin." : "Pin: this pair stays when you match again"}>
            <Icon name="pin" />
          </button>
        )}
        {pair && (
          <Menu label="More actions for this pair">
            {!isFixed && <button onClick={() => p.onUnassign(pair.menteeId)} title="Both stay in the program. This pair is not suggested again.">Release this pair</button>}
            {mentor && <button class="danger-text" onClick={() => setLeaving(mentor)}>Mentor {mentor.firstName} left the program…</button>}
            {mentee && <button class="danger-text" onClick={() => setLeaving(mentee)}>Mentee {mentee.firstName} left the program…</button>}
          </Menu>
        )}
        <button class="icon-btn" title="Close (Esc)" aria-label="Close" onClick={p.review ? p.review.onEnd : p.onClose}><Icon name="close" /></button>
      </div>

      {p.attention && p.attention.length > 0 && (
        <div class={cls("why", p.review && !p.review.open && "done")}>
          <Icon name={p.review && !p.review.open ? "checkCircle" : "warn"} />
          <span>{p.attention.join(". ")}.</span>
        </div>
      )}
      {pair && mentor && mentee && (p.review || !isFixed) && (
        <div class="panel-actions">
          {p.review && (p.review.open
            ? <button ref={main} class="primary" onClick={p.review.onKeep}>Keep pair</button>
            : <button ref={main} class="primary" onClick={p.review.onNext}>Next pair</button>)}
          {!isFixed && <button class={cls(change === "mentor" && "on")} aria-expanded={change === "mentor"} onClick={() => toggle("mentor")}>Change mentor</button>}
          {!isFixed && <button class={cls(change === "mentee" && "on")} aria-expanded={change === "mentee"} onClick={() => toggle("mentee")}>Change mentee</button>}
        </div>
      )}
      {pair && mentor && mentee && !isFixed && change === "mentee" && (
        <MenteeChooser {...p} mentor={mentor} current={mentee.id} onChoose={(id, replace) => { setChange(null); p.onSetMentee(mentor.id, id, replace); }} />
      )}
      {pair && !isFixed && change === "mentor" && mentorChooser}

      <Compare mentor={mentor} mentee={mentee} pair={pair} load={mentor ? p.load.get(mentor.id) ?? 0 : 0} config={p.config} firstRound={p.ctx.firstRound} />

      {pair && (
        <section>
          <h3>Why they fit <Fit score={pair.score} /></h3>
          <Reasons pair={pair} />
        </section>
      )}

      {isFixed && (
        <p class="muted with-icon">
          <Icon name="lock" size={16} /> Pair since the {roundLabel(since!).toLowerCase()}. They are already in contact, so it changes only if somebody leaves the program.
        </p>
      )}

      {mentee && !pair && mentorChooser}
      {mentor && sel.kind === "mentor" && <MenteeChooser {...p} mentor={mentor} current={null} onChoose={(id) => p.onSetMentee(mentor.id, id, null)} />}

      {!pair && (mentee ?? mentor) && (
        <button class="link danger-text" onClick={() => setLeaving((mentee ?? mentor)!)}>
          {mentee ? "Mentee" : "Mentor"} {(mentee ?? mentor)!.firstName} left the program…
        </button>
      )}

      {leaving && <LeaveConfirm person={leaving} partner={pair ? (leaving.role === "mentor" ? mentee : mentor) : undefined} onYes={() => p.onWithdraw(leaving.id)} onNo={() => setLeaving(null)} />}
    </div>
  );
}

function LeaveConfirm({ person, partner, onYes, onNo }: { person: Mentor | Mentee; partner?: Mentor | Mentee; onYes: () => void; onNo: () => void }) {
  return (
    <Confirm title={`${fullName(person)} left the program?`} action="Mark as left" onYes={onYes} onNo={onNo}>
      <p>
        {person.firstName} is not matched again, also not in later rounds.
        {partner && ` ${fullName(partner)} gets a new ${partner.role === "mentee" ? "mentor" : "mentee"} if possible, and a short info mail.`}
      </p>
      <p>Only when somebody really stops. You can take the person back in under “Left the program”.</p>
    </Confirm>
  );
}

/** Everything that speaks for or against the pair, one line each. */
function Reasons({ pair }: { pair: Pair }) {
  const good = pair.reasons.filter((r) => !isWarning(r));
  const bad = pair.reasons.filter((r) => isWarning(r) && !isMinor(r));
  const minor = pair.reasons.filter(isMinor);
  if (!pair.reasons.length && !pair.blocker) return <p class="muted">They have nothing special in common, but the rules allow this pair.</p>;
  return (
    <ul class="reasons">
      {good.map((r) => <li class="good" title={`+${r.points} points`}><Icon name="check" size={15} /> {reasonText(r)}</li>)}
      {pair.blocker && <li class="bad"><Icon name="warn" size={15} /> Chosen by hand against the rules</li>}
      {bad.map((r) => <li class="bad" title={`${r.points} points`}><Icon name="warn" size={15} /> {reasonText(r)}</li>)}
      {minor.map((r) => <li title={`${r.points} points`}><Icon name="info" size={15} /> {reasonText(r)}</li>)}
    </ul>
  );
}

/** Mentor and mentee side by side. What both have is marked. */
/** A long address breaks before the @, not in the middle of a word. */
const email = (a: string) => {
  const [name, host] = a.split("@");
  return <span class="email">{name}<wbr />@{host}</span>;
};

function Compare(p: { mentor?: Mentor; mentee?: Mentee; pair?: Pair; load: number; config: MatchConfig; firstRound: Record<string, number> }) {
  const { mentor: m, mentee: e } = p;
  const real = (list: string[]) => list.filter((x) => x && !/^[0-9a-f]{8}-/.test(x));
  const langs = (x?: Mentor | Mentee) => real(x?.languages ?? []).filter((l) => l !== "English");
  const hobbies = (x?: Mentor | Mentee) => real(x?.hobbies ?? []).map(shortHobby);
  const both = (a: string[], b: string[]) => new Set(a.filter((x) => b.includes(x)));
  const list = (items: string[], common: Set<string>): ComponentChildren =>
    items.length ? items.map((x, i) => <>{i > 0 && ", "}{common.has(x) ? <mark>{x}</mark> : x}</>) : null;
  const sharedL = both(langs(m), langs(e));
  const sharedH = both(hobbies(m), hobbies(e));
  const wish = (x: Mentor | Mentee | undefined) =>
    x &&
    [
      x.role === "mentee" && x.wantsGermanSpeaker && "German-speaking mentor",
      x.wantsSameGender && "same gender",
      x.role === "mentor" && x.preferredCountry && `mentee from ${x.preferredCountry}`,
    ].filter(Boolean).join(", ");

  const rows: [string, ComponentChildren, ComponentChildren][] = [
    ["Program", m && fieldName(m.field), e && fieldName(e.field)],
    ["Studies", m?.studyProgram, e?.studyProgram],
    ["From", m?.nationality, e && [e.nationality, e.homeUniversity].filter(Boolean).join(", ")],
    ["In Munich", m?.availableFrom && `from ${fmtDate(m.availableFrom)}`, e?.arrivalDate && `from ${fmtDate(e.arrivalDate)}`],
    ["Languages", list(langs(m), sharedL), list(langs(e), sharedL)],
    ["Hobbies", list(hobbies(m), sharedH), list(hobbies(e), sharedH)],
    ["German", m && (m.germanSkills ? "Speaks German" : "No German"), null],
    ["Wishes", wish(m), wish(e)],
    ["Places", m && `${p.load} of ${capacityOf(m, p.config)} used`, null],
    ["Email", m && email(m.email), e && email(e.email)],
  ];
  const cols = [m, e].filter(Boolean) as (Mentor | Mentee)[];
  return (
    <div class="compare-wrap">
      <table class={cls("compare", cols.length === 1 && "one")}>
        <thead>
          <tr>
            <td />
            {cols.map((x) => (
              <th scope="col">
                <span class="role">{x.role === "mentor" ? "Mentor" : "Mentee"}</span>
                {fullName(x)}
                {(p.firstRound[x.id] ?? 0) > 0 && <span class="tag">{roundLabel(p.firstRound[x.id])}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows
            .filter(([, a, b]) => (m && a) || (e && b))
            .map(([k, a, b]) => (
              <tr>
                <th scope="row">{k}</th>
                {m && <td>{a || <span class="muted">–</span>}</td>}
                {e && <td>{b || <span class="muted">–</span>}</td>}
              </tr>
            ))}
        </tbody>
      </table>
      {cols.filter((x) => x.comments).map((x) => (
        <blockquote><Icon name="comment" size={16} /><span><b>{x.firstName}:</b> {x.comments}</span></blockquote>
      ))}
    </div>
  );
}

function Search({ value, onInput, placeholder }: { value: string; onInput: (v: string) => void; placeholder: string }) {
  return (
    <label class="search">
      <Icon name="search" size={16} />
      <input type="search" placeholder={placeholder} aria-label={placeholder} value={value} onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
    </label>
  );
}

function Candidate(p: {
  name: string; tag: string; fit: number | null; sub: (string | false | null | undefined)[]; good: string; bad: (string | false)[];
  effect?: string; action: string; strong: boolean; onChoose: () => void;
}) {
  const bad = p.bad.filter(Boolean);
  return (
    <div class="candidate">
      <div>
        <div class="name">{p.name} {p.fit !== null && <Fit score={p.fit} />}{p.tag && <span class="tag">{p.tag}</span>}</div>
        <div class="sub">{p.sub.filter(Boolean).join(", ")}</div>
        {p.good && <div class="sub">In common: {p.good}</div>}
        {bad.length > 0 && <div class="sub attn-text"><Icon name="warn" size={14} /> {bad.join(". ")}</div>}
        {p.effect && <div class="effect">{p.effect}</div>}
      </div>
      <button class={cls(p.strong && "tinted")} onClick={p.onChoose}>{p.action}</button>
    </div>
  );
}

function MentorChooser(p: {
  mentee: Mentee;
  current: string;
  mentors: Mentor[];
  config: MatchConfig;
  load: Map<string, number>;
  forbidden: Set<string>;
  onChoose: (mentorId: string) => void;
}) {
  const [onlyFree, setOnlyFree] = useState(true);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(6);
  // Same order as the matching rules: fitting, same field, free place, then score.
  const all = useMemo(() => {
    const free = (m: Mentor) => (p.load.get(m.id) ?? 0) < capacityOf(m, p.config);
    return candidatesFor(p.mentee, p.mentors, p.config).sort(
      (a, b) =>
        Number(b.score.compatible) - Number(a.score.compatible) ||
        Number(b.mentor.field === p.mentee.field) - Number(a.mentor.field === p.mentee.field) ||
        Number(free(b.mentor)) - Number(free(a.mentor)) ||
        b.score.score - a.score.score,
    );
  }, [p.mentee, p.mentors, p.config, p.load]);
  const isFree = (m: Mentor) => (p.load.get(m.id) ?? 0) < capacityOf(m, p.config);
  // With no free place anywhere, the full mentors are shown at once instead of an empty list.
  const anyFree = all.some(({ mentor, score }) => mentor.id !== p.current && score.compatible && isFree(mentor));
  const q = query.trim().toLowerCase();
  const list = all.filter(({ mentor, score }) => {
    if (mentor.id === p.current) return false;
    if (q) return `${fullName(mentor)} ${mentor.email}`.toLowerCase().includes(q);
    if (!score.compatible) return false;
    return !(onlyFree && anyFree) || isFree(mentor);
  });

  return (
    <section>
      <h3>{p.current ? "Another mentor" : "Choose a mentor"}</h3>
      <Search value={query} onInput={setQuery} placeholder="Search any mentor" />
      {anyFree ? (
        <label class="check">
          <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree((e.target as HTMLInputElement).checked)} />
          Only mentors with a free place
        </label>
      ) : (
        !q && list.length > 0 && <p class="muted">All fitting mentors are full. If you choose one, this mentor gets more mentees than offered, so ask first.</p>
      )}
      {!list.length && <p class="muted">No {q ? "" : "fitting "}mentor found.</p>}
      <div class="candidates">
        {list.slice(0, limit).map(({ mentor, score }) => {
          const used = p.load.get(mentor.id) ?? 0;
          const cap = capacityOf(mentor, p.config);
          const full = used >= cap;
          const bad = score.reasons.filter((r) => isWarning(r) && !isMinor(r)).slice(0, 2);
          return (
            <Candidate
              name={fullName(mentor)}
              fit={score.compatible ? score.score : null}
              tag={p.forbidden.has(pairKey(mentor.id, p.mentee.id)) ? "Released before" : ""}
              sub={[fieldName(mentor.field), mentor.studyProgram, full ? "" : `${cap - used} place${cap - used > 1 ? "s" : ""} free`]}
              good={inCommon(score.reasons)}
              bad={[full && `Full, ${used} of ${mentor.capacity} places used`, !score.compatible && "Does not fit the rules", ...bad.map(reasonText)]}
              action={full || !score.compatible ? "Choose anyway" : "Choose"}
              strong={!full && score.compatible}
              onChoose={() => p.onChoose(mentor.id)}
            />
          );
        })}
      </div>
      {list.length > limit && (
        <button class="link" onClick={() => setLimit(limit + 10)}>Show more ({list.length - limit})</button>
      )}
      <p class="muted">Your choice is pinned, so it stays when you match again.</p>
    </section>
  );
}

function MenteeChooser(
  p: Props & { mentor: Mentor; current: string | null; onChoose: (menteeId: string, replaceMenteeId: string | null) => void },
) {
  const used = p.load.get(p.mentor.id) ?? 0;
  const cap = capacityOf(p.mentor, p.config);
  const hasFree = used < cap;
  const [mode, setMode] = useState<"replace" | "add">("replace");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(6);
  const replaceId = p.current && mode === "replace" ? p.current : null;
  const matched = useMemo(() => new Map(p.pairs.map((x) => [x.menteeId, x.mentorId])), [p.pairs]);
  const own = new Set(p.pairs.filter((x) => x.mentorId === p.mentor.id).map((x) => x.menteeId));
  const inFixed = (id: string) => matched.has(id) && p.fixed.has(pairKey(matched.get(id)!, id));

  // Same order as the rules: fitting, without a mentor first, same field, on time first, then score.
  const all = useMemo(
    () =>
      candidatesForMentor(p.mentor, p.mentees, p.config).sort(
        (a, b) =>
          Number(b.score.compatible) - Number(a.score.compatible) ||
          Number(!matched.has(b.mentee.id)) - Number(!matched.has(a.mentee.id)) ||
          Number(b.mentee.field === p.mentor.field) - Number(a.mentee.field === p.mentor.field) ||
          (p.ctx.firstRound[a.mentee.id] ?? 0) - (p.ctx.firstRound[b.mentee.id] ?? 0) ||
          b.score.score - a.score.score,
      ),
    [p.mentor, p.mentees, p.config, matched, p.ctx],
  );
  const q = query.trim().toLowerCase();
  const hiddenFixed = all.filter(({ mentee }) => !own.has(mentee.id) && inFixed(mentee.id)).length;
  const list = all.filter(({ mentee, score }) => {
    if (own.has(mentee.id) || inFixed(mentee.id)) return false;
    if (q) return `${fullName(mentee)} ${mentee.email}`.toLowerCase().includes(q);
    if (!score.compatible) return false;
    return !onlyOpen || !matched.has(mentee.id);
  });
  const nameOf = (id: string | null) => fullName(p.mentors.find((m) => m.id === id) ?? p.mentees.find((m) => m.id === id));
  const curName = p.current ? fullName(p.mentees.find((m) => m.id === p.current)) : "";

  return (
    <section>
      <h3>{p.current ? `Another mentee for ${p.mentor.firstName}` : `Give ${p.mentor.firstName} a mentee`}</h3>
      {p.current && hasFree && (
        <Segmented
          label="Replace or add"
          value={mode}
          onChange={setMode}
          options={[
            { value: "replace", label: `Replace ${curName}` },
            { value: "add", label: `Add one (${cap - used} place${cap - used > 1 ? "s" : ""} free)` },
          ]}
        />
      )}
      {!replaceId && !hasFree && <p class="warn-text">{p.mentor.firstName} has no free place ({used} of {cap} used). One more mentee is over the limit.</p>}
      <Search value={query} onInput={setQuery} placeholder="Search any mentee" />
      <label class="check">
        <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen((e.target as HTMLInputElement).checked)} />
        Only mentees without a mentor
      </label>
      {!list.length && (
        <p class="muted">
          No fitting mentee {q ? "found" : "is available"}.
          {hiddenFixed > 0 && !q && ` ${hiddenFixed} mentees are in pairs from earlier rounds and stay with their mentors.`}
          {onlyOpen && !q && " Untick the box to see mentees who already have a mentor."}
        </p>
      )}
      <div class="candidates">
        {list.slice(0, limit).map(({ mentee, score }) => {
          const c = planMenteeChange(p.pairs, p.fixed, p.mentors, p.mentees, p.config, p.mentor.id, mentee.id, replaceId);
          const fromLoad = c.fromMentorId ? (p.load.get(c.fromMentorId) ?? 0) - 1 : 0;
          const effect =
            c.kind === "swap"
              ? `Swap: ${nameOf(c.oldMenteeId)} goes to ${nameOf(c.fromMentorId)}.`
              : c.kind === "take" && c.oldMenteeId
                ? `${nameOf(c.oldMenteeId)} does not fit ${nameOf(c.fromMentorId)} and will be without a mentor.`
                : c.kind === "take"
                  ? fromLoad > 0
                    ? `${nameOf(c.fromMentorId)} keeps ${fromLoad} mentee${fromLoad > 1 ? "s" : ""}.`
                    : `${nameOf(c.fromMentorId)} will have no mentee.`
                  : c.kind === "replace"
                    ? `${nameOf(c.oldMenteeId)} will be without a mentor.`
                    : "";
          const bad = score.reasons.filter((r) => isWarning(r) && !isMinor(r)).slice(0, 2);
          const round = p.ctx.firstRound[mentee.id] ?? 0;
          return (
            <Candidate
              name={fullName(mentee)}
              fit={score.compatible ? score.score : null}
              tag={[round > 0 && roundLabel(round), p.forbidden.has(pairKey(p.mentor.id, mentee.id)) && "Released before"].filter(Boolean).join(", ")}
              sub={[fieldName(mentee.field), mentee.nationality, c.fromMentorId ? `with ${nameOf(c.fromMentorId)}` : "without a mentor"]}
              good={inCommon(score.reasons)}
              bad={[!score.compatible && "Does not fit the rules", ...bad.map(reasonText)]}
              effect={effect}
              action={!score.compatible ? "Choose anyway" : c.kind === "swap" ? "Swap" : c.kind === "take" ? "Take over" : "Choose"}
              strong={score.compatible && !c.fromMentorId}
              onChoose={() => p.onChoose(mentee.id, replaceId)}
            />
          );
        })}
      </div>
      {list.length > limit && <button class="link" onClick={() => setLimit(limit + 10)}>Show more ({list.length - limit})</button>}
      {list.length > 0 && (
        <p class="muted">
          Your choice is pinned, so it stays when you match again.{hiddenFixed > 0 && ` ${hiddenFixed} mentees in pairs from earlier rounds are not shown. They stay with their mentors.`}
        </p>
      )}
    </section>
  );
}
