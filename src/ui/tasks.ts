/** The four things people do with the app, in the order of a semester. */
import type { IconName } from "./icons";
import type { RoundMode } from "./util";

export const TASKS: { mode: RoundMode; name: string; icon: IconName; short: string; long: string }[] = [
  {
    mode: "main", name: "Main round", icon: "pair",
    short: "Match everybody once, after the registration deadline.",
    long: "The first matching of the semester. Everybody gets a mail, also people without a match.",
  },
  {
    mode: "late", name: "Late round", icon: "personAdd",
    short: "Match new registrations, or replace somebody who left.",
    long: "Existing pairs stay. New people and free places are matched, on-time registrations first. Only changes get a mail.",
  },
  {
    mode: "broadcast", name: "Broadcast mail", icon: "mail",
    short: "Write to all participants, for example to invite them to a get-together.",
    long: "One text, a personal mail for everybody you choose, also for people without a match.",
  },
  {
    mode: "certificates", name: "Certificates", icon: "seal",
    short: "Thank the mentors with a PDF certificate at the end of the semester.",
    long: "A formal PDF for each mentor, attached to a short mail.",
  },
];
export const taskOf = (m: RoundMode | null) => TASKS.find((t) => t.mode === m) ?? TASKS[0];
