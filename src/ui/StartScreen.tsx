/** First screen: one question. Everything else follows from the answer (or from the dropped files). */
import { fmtDateTime } from "../io/format";
import { roundLabel } from "../io/rounds";
import { Icon } from "./icons";
import { PageHead } from "./kit";
import { TASKS, taskOf } from "./tasks";
import { loadJson, type RoundMode } from "./util";

interface Props {
  /** Task that is open in this window, so people can go back to it. */
  current: RoundMode | null;
  onChoose: (m: RoundMode) => void;
  onResume: () => void;
  onDemo: () => void;
  onGuide: () => void;
  onPickFiles: () => void;
}

export function StartScreen(p: Props) {
  const saved = loadJson<{ round: number; date: string } | null>("lastSaved", null);
  return (
    <div class="page narrow start">
      <PageHead title="What would you like to do?">
        Choose a task. Or <button class="link" onClick={p.onPickFiles}>choose your files</button> or drop them in this window, and
        MentorMatch finds the right task.
      </PageHead>

      {p.current && (
        <div class="group">
          <button class="row nav" onClick={p.onResume}>
            <span class="task-icon solid"><Icon name={taskOf(p.current).icon} size={22} /></span>
            <span class="row-text">
              <span class="row-title">Continue: {taskOf(p.current).name}</span>
              <span class="row-sub">Your work in this window is still here.</span>
            </span>
            <Icon name="forward" />
          </button>
        </div>
      )}

      <div class="group tasks">
        {TASKS.map((t) => (
          <button class="row nav" data-task={t.mode} onClick={() => p.onChoose(t.mode)}>
            <span class="task-icon"><Icon name={t.icon} size={22} /></span>
            <span class="row-text">
              <span class="row-title">{t.name}</span>
              <span class="row-sub">{t.short}</span>
            </span>
            <Icon name="forward" />
          </button>
        ))}
      </div>
      {saved && (
        <p class="group-foot">
          Last saved in this browser: {roundLabel(saved.round)}, {fmtDateTime(new Date(saved.date))}.
        </p>
      )}

      <section class="group-wrap">
        <div class="group-head"><h2>New here?</h2></div>
        <div class="group">
          <button class="row nav" onClick={p.onDemo}>
            <span class="row-icon"><Icon name="play" /></span>
            <span class="row-text">
              <span class="row-title">Practice with demo data</span>
              <span class="row-sub">Invented people. Click through everything, nothing is sent.</span>
            </span>
            <Icon name="forward" />
          </button>
          <button class="row nav" onClick={p.onGuide}>
            <span class="row-icon"><Icon name="book" /></span>
            <span class="row-text">
              <span class="row-title">Read the short guide</span>
              <span class="row-sub">What to do when, in two minutes.</span>
            </span>
            <Icon name="forward" />
          </button>
        </div>
        <p class="group-foot privacy"><Icon name="lock" size={15} /> Files are read only in this browser. Nothing is uploaded.</p>
      </section>
    </div>
  );
}
