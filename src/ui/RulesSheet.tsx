/** Rules and weights of the matching. Every change applies at once; pinned pairs stay. */
import { useState } from "preact/hooks";
import { DEFAULT_CONFIG, DEFAULT_WEIGHTS, SHORTAGE_TEXT, shortageOf, withShortage, type MatchConfig, type Shortage, type Weights } from "../engine/types";
import { Group, Row, Sheet, Switch } from "./kit";

const WEIGHT_LABELS: [keyof Weights, string, string][] = [
  ["hobby", "Shared hobby", "Per shared hobby. The first choice counts most."],
  ["hobbyArea", "Similar interests", "Different hobbies of the same kind, for example two sports."],
  ["language", "Shared language", "English does not count, everybody speaks it."],
  ["germanWish", "Wish for a German-speaking mentor", "Plus if it is met, minus if not."],
  ["genderWish", "Wish for the same gender", "Minus if it is not met."],
  ["preferredCountry", "Preferred country of the mentor", "Plus if the mentee comes from there."],
  ["sameProgram", "Same study program", ""],
  ["sameLevel", "Same level (Bachelor or Master)", ""],
  ["availability", "Mentor arrives after the mentee", "Minus, full from 30 days."],
  ["ageGap", "Large age gap", "Minus from 5 years, full from 10 years."],
];

const SHORTAGE: [Shortage, string, string][] = [
  ["mixFirst", SHORTAGE_TEXT.mixFirst, "More mentors take part, and each has fewer mentees."],
  ["secondFirst", SHORTAGE_TEXT.secondFirst, "More pairs stay in the same field, but some mentors have more mentees."],
  ["neverMix", SHORTAGE_TEXT.neverMix, "Every pair has the same field. More mentees can stay without a mentor."],
];

export function RulesSheet({ config, onConfig, onClose }: { config: MatchConfig; onConfig: (c: MatchConfig) => void; onClose: () => void }) {
  const setW = (k: keyof Weights, v: number) => onConfig({ ...config, weights: { ...config.weights, [k]: v } });
  const [before] = useState(config);
  return (
    <Sheet
      title="Rules"
      onClose={onClose}
      onDiscard={JSON.stringify(before) !== JSON.stringify(config) ? () => onConfig(before) : undefined}
      foot={
        <button
          class="link"
          onClick={() =>
            onConfig({
              ...config,
              crossFieldPairs: DEFAULT_CONFIG.crossFieldPairs,
              sameGenderHard: DEFAULT_CONFIG.sameGenderHard,
              fallbackOrder: DEFAULT_CONFIG.fallbackOrder,
              maxMenteesPerMentor: DEFAULT_CONFIG.maxMenteesPerMentor,
              weights: DEFAULT_WEIGHTS,
            })
          }
        >
          Restore defaults
        </button>
      }
    >
      <p class="muted">A change recalculates the matching at once. Pinned pairs stay.</p>
      <Group title="If there are too few mentors" foot="Both happen only if no mentor in the same field is free. ECE is always matched only with ECE.">
        {SHORTAGE.map(([k, title, sub]) => (
          <label class="row" key={k}>
            <input type="radio" name="shortage" checked={shortageOf(config) === k} onChange={() => onConfig(withShortage(config, k))} />
            <span class="row-text">
              <span class="row-title">{title}</span>
              <span class="row-sub">{sub}</span>
            </span>
          </label>
        ))}
      </Group>
      <Group title="For every pair">
        <Row label title="Same gender is a must if somebody wishes it" sub="Then some people can stay without a match.">
          <Switch on={config.sameGenderHard} onChange={(v) => onConfig({ ...config, sameGenderHard: v })} />
        </Row>
        <Row label title="Mentees per mentor" sub="A mentor gets a second mentee only if necessary.">
          <select
            value={String(config.maxMenteesPerMentor ?? "")}
            onChange={(e) => {
              const v = (e.target as HTMLSelectElement).value;
              onConfig({ ...config, maxMenteesPerMentor: v ? Number(v) : null });
            }}
          >
            <option value="">As many as the mentor offers</option>
            <option value="2">At most 2</option>
            <option value="1">At most 1</option>
          </select>
        </Row>
      </Group>
      <details class="disclosure">
        <summary>Points for a good fit (advanced)</summary>
        <div class="group">
          {WEIGHT_LABELS.map(([k, label, hint]) => (
            <Row label title={label} sub={hint}>
              <input type="number" min={0} max={200} value={config.weights[k]} onInput={(e) => setW(k, Number((e.target as HTMLInputElement).value) || 0)} />
            </Row>
          ))}
        </div>
      </details>
    </Sheet>
  );
}
