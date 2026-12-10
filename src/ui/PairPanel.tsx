/**
 * Side panel to review one pair, one mentee without a mentor, or one mentor without a mentee.
 * All manual changes happen here, with plain words and a short explanation of the effect.
 */
import { useEffect, useMemo, useState } from "preact/hooks";
import { candidatesFor, candidatesForMentor, capacityOf, pairKey } from "../engine/match";
import { planMenteeChange } from "../io/manual";
import type { MatchConfig, Mentee, Mentor, Pair } from "../engine/types";
import { blockerText, fieldName, fmtDate, fullName, isWarning, reasonText, shortHobby } from "../io/format";
import { roundLabel, type RoundContext } from "../io/rounds";
import { cls } from "./util";

export type Selection = { kind: "pair" | "mentee"; menteeId: string } | { kind: "mentor"; mentorId: string };

interface Props {
  selection: Selection;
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
  const [tab, setTab] = useState<"mentor" | "mentee">("mentor");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && p.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p.onClose]);

  const sel = p.selection;
  const mentee = sel.kind !== "mentor" ? p.mentees.find((m) => m.id === sel.menteeId) : undefined;
  const pair = mentee ? p.pairs.find((x) => x.menteeId === mentee.id) : undefined;
  const mentor =
    sel.kind === "mentor" ? p.mentors.find((m) => m.id === sel.mentorId) : pair ? p.mentors.find((m) => m.id === pair.mentorId) : undefined;
  const isFixed = !!pair && p.fixed.has(pairKey(pair.mentorId, pair.menteeId));
  const since = isFixed ? p.ctx.fixedPairs.find((f) => f.mentorEmail === pair!.mentorId && f.menteeEmail === pair!.menteeId)?.since ?? 0 : null;

  const title = pair ? "Pair" : mentee ? "Mentee without a mentor" : "Mentor without a mentee";
  const mentorPairs = mentor ? p.pairs.filter((x) => x.mentorId === mentor.id) : [];

  return (
    <div class="overlay side" onClick={p.onClose}>
      <div class="panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div class="panel-head">
          <h2>{title}</h2>
          {isFixed && <span class="chip">since {roundLabel(since!)}</span>}
          {pair?.locked && !isFixed && <span class="chip good">📌 pinned</span>}
          <button class="icon close" title="Close (Esc)" onClick={p.onClose}>✕</button>
        </div>

        {/* ---- the people */}
        <div class={cls("people", mentor && mentee && "two")}>
          {mentor && <PersonCard person={mentor} label="Mentor" load={p.load.get(mentor.id) ?? 0} config={p.config} round={p.ctx.firstRound[mentor.id]} />}
          {mentee && <PersonCard person={mentee} label="Mentee" round={p.ctx.firstRound[mentee.id]} />}
        </div>

        {pair && (
          <section>
            <h3>Why this pair <span class={cls("score", pair.score >= 20 ? "hi" : pair.score < 0 ? "lo" : "")}>{pair.score}</span></h3>
            <div class="chips">
              {pair.blocker && <span class="chip bad">{blockerText(pair)}</span>}
              {pair.reasons.map((r) => (
                <span class={cls("chip", isWarning(r) ? "bad" : "good")}>{reasonText(r)}</span>
              ))}
              {!pair.reasons.length && !pair.blocker && <span class="muted small">Nothing special in common – the rules still allow this pair.</span>}
            </div>
          </section>
        )}

        {/* ---- change: from the mentee's side or from the mentor's side */}
        {pair && mentor && mentee && !isFixed && (
          <div class="tabs panel-tabs">
            <button class={cls(tab === "mentor" && "active")} onClick={() => setTab("mentor")}>Change mentor</button>
            <button class={cls(tab === "mentee" && "active")} onClick={() => setTab("mentee")}>Change mentee</button>
          </div>
        )}
        {pair && mentor && mentee && !isFixed && tab === "mentee" && (
          <MenteeChooser {...p} mentor={mentor} current={mentee.id} onChoose={(id, replace) => p.onSetMentee(mentor.id, id, replace)} />
        )}
        {mentee && !isFixed && (!pair || tab === "mentor") && (
          <MentorChooser
            mentee={mentee}
            current={pair?.mentorId ?? ""}
            mentors={p.mentors}
            config={p.config}
            load={p.load}
            forbidden={p.forbidden}
            onChoose={(id) => p.onAssign(mentee.id, id)}
          />
        )}

        {mentor && sel.kind === "mentor" && (
          <>
            {mentorPairs.length > 0 && (
              <section>
                <h3>Mentees</h3>
                <ul class="plain">{mentorPairs.map((x) => <li>{fullName(p.mentees.find((m) => m.id === x.menteeId))}</li>)}</ul>
              </section>
            )}
            <MenteeChooser {...p} mentor={mentor} current={null} onChoose={(id) => p.onSetMentee(mentor.id, id, null)} />
          </>
        )}

        {/* ---- other actions */}
        <section>
          <h3>Other actions</h3>
          {isFixed && (
            <p class="muted small">
              This pair is from an earlier round and already in contact. It changes only if somebody leaves the program.
            </p>
          )}
          {pair && !isFixed && (
            <div class="action">
              <button class={cls(pair.locked && "on")} onClick={() => p.onToggleLock(pair.menteeId)}>
                📌 {pair.locked ? "Unpin" : "Pin this pair"}
              </button>
              <span class="muted small">Pinned pairs stay when you re-optimize.</span>
            </div>
          )}
          {pair && !isFixed && (
            <div class="action">
              <button onClick={() => p.onUnassign(pair.menteeId)}>Release this pair</button>
              <span class="muted small">
                Both stay in the program. {mentee && fullName(mentee)} moves to “Mentees without a mentor”, and this pair is
                not suggested again.
              </span>
            </div>
          )}
          <LeaveActions mentor={mentor && (sel.kind === "mentor" || pair) ? mentor : undefined} mentee={mentee} onWithdraw={p.onWithdraw} />
        </section>
      </div>
    </div>
  );
}

function LeaveActions({ mentor, mentee, onWithdraw }: { mentor?: Mentor; mentee?: Mentee; onWithdraw: (id: string) => void }) {
  const [confirm, setConfirm] = useState<Mentor | Mentee | null>(null);
  const people = [mentor, mentee].filter(Boolean) as (Mentor | Mentee)[];
  if (confirm) {
    const partner = confirm.role === "mentor" ? mentee : mentor;
    return (
      <div class="confirm">
        <p>
          <b>{fullName(confirm)} left the program?</b>
        </p>
        <ul class="plain small">
          <li>{fullName(confirm)} is not matched again, also not in later rounds.</li>
          {partner && <li>{fullName(partner)} gets a new {partner.role === "mentee" ? "mentor" : "mentee"} if possible, and a short info mail.</li>}
          <li>You can undo this under “Withdrawn”.</li>
        </ul>
        <div class="inline">
          <button class="danger" onClick={() => onWithdraw(confirm.id)}>Yes, {confirm.firstName} left</button>
          <button class="link" onClick={() => setConfirm(null)}>Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <div class="action">
      <div class="inline wrap">
        {people.map((x) => (
          <button class="danger-outline" onClick={() => setConfirm(x)}>
            {x.role === "mentor" ? "Mentor" : "Mentee"} {x.firstName} left the program…
          </button>
        ))}
      </div>
      <span class="muted small">Only when somebody really stops. For a different partner, use the list above.</span>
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
  const q = query.trim().toLowerCase();
  const list = all.filter(({ mentor, score }) => {
    if (mentor.id === p.current) return false;
    if (q) return `${fullName(mentor)} ${mentor.email}`.toLowerCase().includes(q);
    if (!score.compatible) return false;
    return !onlyFree || (p.load.get(mentor.id) ?? 0) < capacityOf(mentor, p.config);
  });

  return (
    <section>
      <h3>{p.current ? "Choose another mentor" : "Choose a mentor"}</h3>
      <div class="inline wrap chooser-tools">
        <label class="check small">
          <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree((e.target as HTMLInputElement).checked)} />
          only mentors with a free place
        </label>
        <input class="search" placeholder="Search any mentor …" value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
      </div>
      {!list.length && (
        <p class="muted small">
          {onlyFree && !q ? "No fitting mentor has a free place. Untick the box to see mentors who are full." : "No mentor found."}
        </p>
      )}
      <div class="candidates">
        {list.slice(0, limit).map(({ mentor, score }) => {
          const used = p.load.get(mentor.id) ?? 0;
          const cap = capacityOf(mentor, p.config);
          const full = used >= cap;
          const good = score.reasons.filter((r) => !isWarning(r)).slice(0, 3);
          const bad = score.reasons.filter(isWarning).slice(0, 2);
          return (
            <div class={cls("candidate", !score.compatible && "nofit")}>
              <div class="c-main">
                <div class="name">
                  {fullName(mentor)}
                  {p.forbidden.has(pairKey(mentor.id, p.mentee.id)) && <span class="tag" title="You released this pair before">released before</span>}
                </div>
                <div class="sub">
                  {[fieldName(mentor.field), mentor.studyProgram].filter(Boolean).join(" · ")}
                </div>
                <div class="chips">
                  <span class={cls("chip", full ? "bad" : "good")}>{full ? `full (${used}/${mentor.capacity})` : `${cap - used} place${cap - used > 1 ? "s" : ""} free`}</span>
                  {!score.compatible && <span class="chip bad">does not fit the rules</span>}
                  {good.map((r) => <span class="chip good">{reasonText(r)}</span>)}
                  {bad.map((r) => <span class="chip bad">{reasonText(r)}</span>)}
                </div>
              </div>
              <div class="c-side">
                {score.compatible && <span class={cls("score", score.score >= 20 ? "hi" : score.score < 0 ? "lo" : "")}>{score.score}</span>}
                <button class={cls(!full && score.compatible && "primary-soft")} onClick={() => p.onChoose(mentor.id)}>
                  {full || !score.compatible ? "Choose anyway" : "Choose"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {list.length > limit && (
        <button class="link" onClick={() => setLimit(limit + 10)}>Show more ({list.length - limit})</button>
      )}
      <p class="muted small">Your choice is pinned automatically, so re-optimizing keeps it.</p>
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
      <h3>{p.current ? `Choose another mentee for ${p.mentor.firstName}` : `Give ${p.mentor.firstName} a mentee`}</h3>
      {p.current && hasFree && (
        <div class="tabs small-tabs">
          <button class={cls(mode === "replace" && "active")} onClick={() => setMode("replace")}>Replace {curName}</button>
          <button class={cls(mode === "add" && "active")} onClick={() => setMode("add")}>
            Add as extra mentee ({cap - used} place{cap - used > 1 ? "s" : ""} free)
          </button>
        </div>
      )}
      {!replaceId && !hasFree && <p class="small warn-text">{p.mentor.firstName} has no free place ({used}/{cap}). Adding a mentee goes over capacity.</p>}
      <div class="inline wrap chooser-tools">
        <label class="check small">
          <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen((e.target as HTMLInputElement).checked)} />
          only mentees without a mentor
        </label>
        <input class="search" placeholder="Search any mentee …" value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
      </div>
      {!list.length && (
        <p class="muted small">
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
                ? `${nameOf(c.oldMenteeId)} does not fit ${nameOf(c.fromMentorId)} → ${nameOf(c.oldMenteeId)} will be without a mentor.`
                : c.kind === "take"
                  ? fromLoad > 0
                    ? `${nameOf(c.fromMentorId)} keeps ${fromLoad} mentee${fromLoad > 1 ? "s" : ""}.`
                    : `${nameOf(c.fromMentorId)} will have no mentee.`
                  : c.kind === "replace"
                    ? `${nameOf(c.oldMenteeId)} will be without a mentor.`
                    : "";
          const good = score.reasons.filter((r) => !isWarning(r)).slice(0, 3);
          const bad = score.reasons.filter(isWarning).slice(0, 2);
          const round = p.ctx.firstRound[mentee.id] ?? 0;
          return (
            <div class={cls("candidate", !score.compatible && "nofit")}>
              <div class="c-main">
                <div class="name">
                  {fullName(mentee)}
                  {round > 0 && <span class="tag late">{roundLabel(round)}</span>}
                  {p.forbidden.has(pairKey(p.mentor.id, mentee.id)) && <span class="tag">released before</span>}
                </div>
                <div class="sub">
                  {[fieldName(mentee.field), mentee.studyProgram, mentee.nationality].filter(Boolean).join(" · ")}
                </div>
                <div class="chips">
                  {c.fromMentorId ? <span class="chip">with {nameOf(c.fromMentorId)}</span> : <span class="chip good">without a mentor</span>}
                  {!score.compatible && <span class="chip bad">does not fit the rules</span>}
                  {good.map((r) => <span class="chip good">{reasonText(r)}</span>)}
                  {bad.map((r) => <span class="chip bad">{reasonText(r)}</span>)}
                </div>
                {effect && <div class="effect">↳ {effect}</div>}
              </div>
              <div class="c-side">
                {score.compatible && <span class={cls("score", score.score >= 20 ? "hi" : score.score < 0 ? "lo" : "")}>{score.score}</span>}
                <button class={cls(score.compatible && !c.fromMentorId && "primary-soft")} onClick={() => p.onChoose(mentee.id, replaceId)}>
                  {!score.compatible ? "Choose anyway" : c.kind === "swap" ? "Swap" : c.kind === "take" ? "Take over" : "Choose"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {list.length > limit && <button class="link" onClick={() => setLimit(limit + 10)}>Show more ({list.length - limit})</button>}
      {list.length > 0 && (
        <p class="muted small">
          Your choice is pinned automatically.{hiddenFixed > 0 && ` ${hiddenFixed} mentees in pairs from earlier rounds are not shown – they stay with their mentors.`}
        </p>
      )}
    </section>
  );
}

function PersonCard({ person, label, load, config, round }: { person: Mentor | Mentee; label: string; load?: number; config?: MatchConfig; round?: number }) {
  const facts: [string, string][] = [
    // The new form asks only mentors for their study program.
    ["Field", [fieldName(person.field), person.studyProgram].filter(Boolean).join(" · ")],
    ["Email", person.email],
  ];
  if (person.role === "mentor") {
    facts.push(["Places", `${load ?? 0} of ${config ? capacityOf(person, config) : person.capacity} used`]);
    if (person.availableFrom) facts.push(["In Munich from", fmtDate(person.availableFrom)]);
    facts.push(["German", person.germanSkills ? "yes" : "no"]);
    if (person.preferredCountry) facts.push(["Preferred country", person.preferredCountry]);
    if (person.wantsSameGender) facts.push(["Wishes", "mentee of the same gender"]);
  } else {
    facts.push(["From", [person.nationality, person.homeUniversity].filter(Boolean).join(" · ") || "–"]);
    if (person.arrivalDate) facts.push(["Arrives", fmtDate(person.arrivalDate)]);
    const wishes = [person.wantsGermanSpeaker && "German-speaking mentor", person.wantsSameGender && "mentor of the same gender"].filter(Boolean);
    if (wishes.length) facts.push(["Wishes", wishes.join(", ")]);
  }
  const langs = person.languages.filter((l) => l !== "English" && !/^[0-9a-f]{8}-/.test(l));
  if (langs.length) facts.push(["Languages", langs.join(", ")]);
  const hobbies = person.hobbies.filter((h) => !/^[0-9a-f]{8}-/.test(h)).map(shortHobby);
  if (hobbies.length) facts.push(["Hobbies", hobbies.join(", ")]);

  return (
    <div class="person-card">
      <div class="pc-label">
        {label}
        {(round ?? 0) > 0 && <span class="tag late">{roundLabel(round!)}</span>}
      </div>
      <div class="pc-name">{fullName(person)}</div>
      <dl>
        {facts.map(([k, v]) => (
          <>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </>
        ))}
      </dl>
      {person.comments && <div class="pc-comment">💬 {person.comments}</div>}
    </div>
  );
}
