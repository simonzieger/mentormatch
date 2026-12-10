/**
 * Scores one mentor-mentee pair. Higher is better.
 * Every point is explained by a Reason, so that a human can check the match.
 */
import { hobbyArea, hobbyKey } from "./normalize";
import type { Field, MatchConfig, Mentee, Mentor, PairScore, Reason } from "./types";

const RANK_WEIGHT = [1, 0.8, 0.6];
const rankWeight = (i: number) => RANK_WEIGHT[i] ?? 0.5;
const DAY = 24 * 3600 * 1000;

export function fieldsCompatible(a: Field, b: Field, config: MatchConfig): "same" | "cross" | "no" {
  if (a === b) return "same";
  const ok = config.crossFieldPairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return ok ? "cross" : "no";
}

export function scorePair(mentor: Mentor, mentee: Mentee, config: MatchConfig): PairScore {
  const w = config.weights;
  const reasons: Reason[] = [];
  const add = (code: Reason["code"], points: number, detail?: string) => {
    if (points !== 0) reasons.push({ code, points: Math.round(points * 10) / 10, detail });
  };

  // ---- hard rules
  // Somebody registered as mentor AND mentee (same email): never pair them with themselves.
  if (mentor.email.toLowerCase() === mentee.email.toLowerCase()) return blocked("self");
  if (!mentor.field || !mentee.field) return blocked("missingField");
  const fit = fieldsCompatible(mentor.field, mentee.field, config);
  if (fit === "no") return blocked("field");
  const genderKnown = mentor.gender !== "unknown" && mentee.gender !== "unknown";
  // The wish of either side counts (the mentee's or the mentor's).
  const genderMissed = !!(mentee.wantsSameGender || mentor.wantsSameGender) && genderKnown && mentor.gender !== mentee.gender;
  if (genderMissed && config.sameGenderHard) return blocked("gender");

  // ---- field (handled as a priority rule in match.ts, not as points)
  if (fit === "cross") reasons.push({ code: "crossField", points: 0 });

  // ---- hobbies: exact matches by rank, else same interest area
  const mentorHobbies = mentor.hobbies.map(hobbyKey);
  const usedAreas = new Set<string>();
  mentee.hobbies.forEach((h, i) => {
    const j = mentorHobbies.indexOf(hobbyKey(h));
    if (j >= 0) {
      add("hobby", w.hobby * ((rankWeight(i) + rankWeight(j)) / 2), h);
      return;
    }
    const area = hobbyArea(h);
    if (area && !usedAreas.has(area) && mentor.hobbies.some((m) => hobbyArea(m) === area)) {
      usedAreas.add(area);
      add("hobbyArea", w.hobbyArea, area);
    }
  });

  // ---- languages (English is a requirement for everyone, so it does not count)
  const ignore = new Set(["English", ...(config.ignoreLanguages ?? [])]);
  const mentorLangs = mentor.languages.filter((l) => !ignore.has(l));
  mentee.languages
    .filter((l) => !ignore.has(l))
    .forEach((l, i) => {
      const j = mentorLangs.indexOf(l);
      if (j >= 0) add("language", w.language * ((rankWeight(i) + rankWeight(j)) / 2), l);
    });

  // ---- German-speaking mentor wish
  if (mentee.wantsGermanSpeaker) {
    const speaksGerman = mentor.germanSkills || mentor.languages.includes("German");
    add(speaksGerman ? "germanWishMet" : "germanWishMissed", speaksGerman ? w.germanWish : -w.germanWish);
  }

  // ---- same-gender wish (soft rule)
  if (genderMissed) add("genderWishMissed", -w.genderWish);

  // ---- preferred country of the mentor
  if (mentor.preferredCountry) {
    const p = mentor.preferredCountry;
    if (p === mentee.nationality || p === mentee.homeCountry) add("preferredCountry", w.preferredCountry, p);
  }

  // ---- study program and level
  if (mentor.studyProgram && mentor.studyProgram === mentee.studyProgram) {
    add("sameProgram", w.sameProgram, mentor.studyProgram);
  } else if (mentor.level !== "unknown" && mentor.level === mentee.level) {
    add("sameLevel", w.sameLevel, mentor.level === "bsc" ? "BSc" : mentor.level === "msc" ? "MSc" : "Exchange");
  }

  // ---- availability: mentor is in Munich only after the mentee arrives
  if (mentor.availableFrom && mentee.arrivalDate) {
    const lateDays = Math.round((mentor.availableFrom.getTime() - mentee.arrivalDate.getTime()) / DAY);
    if (lateDays > 3) {
      add("lateAvailability", -w.availability * Math.min(1, lateDays / 30), `${lateDays}`);
    }
  }

  // ---- age gap (only if larger than 5 years)
  if (mentor.birthDate && mentee.birthDate) {
    const years = Math.abs(mentor.birthDate.getTime() - mentee.birthDate.getTime()) / (365.25 * DAY);
    if (years > 5) add("ageGap", -w.ageGap * Math.min(1, (years - 5) / 5), `${Math.round(years)}`);
  }

  const score = Math.round(reasons.reduce((s, r) => s + r.points, 0) * 10) / 10;
  return { compatible: true, score, reasons };
}

function blocked(blocker: PairScore["blocker"]): PairScore {
  return { compatible: false, blocker, score: -Infinity, reasons: [] };
}
