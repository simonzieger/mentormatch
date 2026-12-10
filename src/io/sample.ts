// With the .ts ending, so that the Node scripts (npm run sample) can load this file directly.
import { FORM_FIELDS, FORM_HOBBIES, FORM_PROGRAM_FIELD } from "./formSpec.ts";
/**
 * Fake demo data in the shape of the Confluence export.
 * All people are invented; emails use the reserved example.org domain.
 * Contains an old registration round and duplicates, to show the filters.
 */

export const HOBBIES = [
  "adventure sports / rafting / paintball / paragliding", "astronomy", "athletics / gymnastics / calisthenics",
  "badminton / tennis / table tennis / feather ball / squash / ping pong", "board games / chess / card games",
  "cinema / movies / series", "classical concerts / jazz / opera", "climbing / bouldering", "comics / anime / manga",
  "computer / video games", "cooking / baking / food", "dancing", "fitness / gym / bodybuilding / circuit training / crossfit",
  "football / soccer", "hiking / trekking / backpacking / mountaineering / camping",
  "learning languages / cultures / intercultural / TalkTUM[i:] Language Café", "listening to music / concerts",
  "museums / history / art / architecture", "nature / picnics / botanics", "partying / going out / clubbing / nightlife / bars",
  "photography", "playing an instrument (eg piano, guitar, drums, saxophone, etc) / music / composing music / playing in a band",
  "reading / poetry", "running, jogging", "skiing / snowboarding / winter sports", "swimming / water sports",
  "travelling / tourism / sightseeing / city trips", "volleyball / beach volleyball / basketball (facilities at campus Garching)",
  "yoga, meditation",
];

const COUNTRIES: [string, string[], string[], string[]][] = [
  // country, languages, first names, last names (invented combinations)
  ["Spain", ["Spanish", "Catalan"], ["Lucía", "Pablo", "Marta", "Javier", "Elena", "Sergio"], ["García", "Fernández", "López", "Navarro", "Ortega"]],
  ["Italy", ["Italian"], ["Giulia", "Marco", "Chiara", "Luca", "Sara", "Matteo"], ["Rossi", "Bianchi", "Romano", "Greco", "Conti"]],
  ["France", ["French"], ["Camille", "Louis", "Chloé", "Hugo", "Léa", "Théo"], ["Martin", "Bernard", "Dubois", "Moreau", "Laurent"]],
  ["China", ["Chinese"], ["Wei", "Xin", "Yue", "Hao", "Jing", "Lei"], ["Wang", "Li", "Zhang", "Chen", "Liu"]],
  ["India", ["Hindi", "Tamil"], ["Aarav", "Priya", "Rohan", "Ananya", "Kiran", "Meera"], ["Sharma", "Iyer", "Patel", "Nair", "Rao"]],
  ["Brazil", ["Portuguese"], ["Ana", "João", "Beatriz", "Lucas", "Mariana", "Rafael"], ["Silva", "Santos", "Oliveira", "Souza", "Costa"]],
  ["Turkey", ["Turkish"], ["Elif", "Emre", "Zeynep", "Can", "Deniz", "Burak"], ["Yılmaz", "Kaya", "Demir", "Şahin", "Aydın"]],
  ["South Korea", ["Korean"], ["Ji-woo", "Min-jun", "Seo-yeon", "Ha-eun", "Do-yun"], ["Kim", "Park", "Lee", "Choi", "Jung"]],
  ["United States of America (USA)", ["English", "Spanish"], ["Emily", "Jacob", "Olivia", "Noah", "Ava", "Ethan"], ["Smith", "Johnson", "Brown", "Miller", "Davis"]],
  ["Holland", ["Dutch"], ["Sanne", "Daan", "Lotte", "Bram", "Fleur"], ["de Vries", "Jansen", "Bakker", "Visser", "Smit"]],
  ["Mexico", ["Spanish"], ["Sofía", "Diego", "Valeria", "Mateo", "Ximena"], ["Hernández", "Martínez", "Ramírez", "Flores", "Morales"]],
  ["Japan", ["Japanese"], ["Yuki", "Haruto", "Aoi", "Ren", "Hina"], ["Sato", "Suzuki", "Takahashi", "Tanaka", "Ito"]],
];
const GERMAN_FIRST = ["Anna", "Lukas", "Lea", "Jonas", "Marie", "Felix", "Sophie", "Paul", "Laura", "Tim", "Hannah", "Max", "Julia", "Niklas", "Lena", "Simon"];
const GERMAN_LAST = ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Hoffmann", "Schulz", "Huber", "Maier"];

const PROGRAMS = {
  informatics: ["MSc Informatics", "MSc Data Engineering and Analytics", "MSc Robotics Cognition Intelligence", "BSc Informatics", "MSc Software Engineering"],
  mathematics: ["MSc Mathematics", "MSc Mathematics in Data Science", "BSc Mathematics", "MSc Mathematical Finance and Actuarial Science"],
  ece: ["MSc Electrical and Computer Engineering", "BSc Electrical and Computer Engineering", "MSc Microelectronics and Chip Design"],
};
const SUBJECT = {
  informatics: "Informatics (Computer Science)",
  mathematics: "Mathematics",
  ece: "Electrical and Computer Engineering",
};
const EXCHANGE = {
  informatics: "Exchange studies at TUM CIT Informatics",
  mathematics: "Exchange studies at TUM CIT Mathematics",
  ece: "Exchange studies at TUM CIT Electrical and Computer Engineering",
};
const UNIS: Record<string, string[]> = {
  Spain: ["Universidad Politécnica de Madrid", "Universitat Politècnica de Catalunya"],
  Italy: ["Politecnico di Milano", "Sapienza Università di Roma"],
  France: ["École Polytechnique", "Université Paris-Saclay"],
  China: ["Tsinghua University", "Zhejiang University"],
  India: ["IIT Bombay", "IIT Madras"],
  Brazil: ["Universidade de São Paulo"],
  Turkey: ["Middle East Technical University"],
  "South Korea": ["KAIST", "Seoul National University"],
  "United States of America (USA)": ["Georgia Institute of Technology"],
  Holland: ["TU Delft"],
  Mexico: ["Tecnológico de Monterrey"],
  Japan: ["University of Tokyo"],
};

type FieldKey = keyof typeof PROGRAMS;

/** Small deterministic random generator, so the demo is the same every time. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export const MENTOR_HEADERS = [
  "Created", "First Name(s) *", "Family Name *", "Gender *", "Birth date *", "Email *", "Nationality *",
  "TUM study program *", "Subject area Affiliation*", "German skills *", "Language 1", "Language 2", "Language 3",
  "Preferred mentee country", "Hobby 1 *", "Hobby 2", "Hobby 3",
  "Your capacities of mentoring support - number of mentees *", "Availability *", "Additional comments",
];
export const MENTEE_HEADERS = [
  "Created", "First Name(s) *", "Family Name *", "Gender *", "Birth date *", "Email *", "Nationality *",
  "Country of home university *", "Home university *", "TUM Study Program *", "Subject area affiliation*",
  "Language 1", "Language 2", "Language 3", "Would you prefer a German-speaking mentor? *",
  "Hobby 1 *", "Hobby 2", "Hobby 3", "Arrival date *", "Would you prefer a mentor of your gender? *", "Additional information",
];

/**
 * Invented demo exports. With `late: true`, a few registrations after the main round (September) are added,
 * so a late round can be tried: main round with the normal demo, then a late round with the late demo.
 */
export function makeSample(opts: { late?: boolean } = {}): { mentors: unknown[][]; mentees: unknown[][] } {
  const r = rng(42);
  const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)];
  const pickN = <T,>(a: T[], n: number): T[] => {
    const copy = [...a];
    const out: T[] = [];
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(r() * copy.length), 1)[0]);
    return out;
  };
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 9 + Math.floor(r() * 10), Math.floor(r() * 60));
  const gender = () => (r() < 0.48 ? "female" : r() < 0.96 ? "male" : "inter / diverse");
  const used = new Set<string>();
  // Every name once: a demo full of namesakes would look like double registrations.
  const usedNames = new Set<string>();
  const uniqueName = (firsts: string[], lasts: string[]): [string, string] => {
    let first = pick(firsts);
    let last = pick(lasts);
    for (let i = 0; i < 30 && usedNames.has(`${first} ${last}`); i++) {
      first = pick(firsts);
      last = pick(lasts);
    }
    // Small name lists: take the first free combination.
    for (const f of firsts) for (const l of lasts) if (usedNames.has(`${first} ${last}`) && !usedNames.has(`${f} ${l}`)) [first, last] = [f, l];
    usedNames.add(`${first} ${last}`);
    return [first, last];
  };
  const email = (f: string, l: string) => {
    let e = `${f}.${l}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z.]/g, "");
    while (used.has(e)) e += Math.floor(r() * 10);
    used.add(e);
    return `${e}@example.org`;
  };
  const fieldOf = (i: number, split: [number, number]): FieldKey =>
    i % 10 < split[0] ? "informatics" : i % 10 < split[1] ? "mathematics" : "ece";

  const mentors: unknown[][] = [MENTOR_HEADERS];
  // Mentors: fewer in Informatics/Mathematics, more in ECE than mentees there – so the demo has both
  // mentees and mentors without a partner. The app must not assume which side is larger.
  const addMentor = (i: number, created: Date) => {
    const f = fieldOf(i, [4, 6]);
    const intl = r() < 0.25 ? pick(COUNTRIES) : null;
    const [first, last] = intl ? uniqueName(intl[2], intl[3]) : uniqueName(GERMAN_FIRST, GERMAN_LAST);
    const langs = intl ? [...intl[1]] : r() < 0.6 ? pickN(["Spanish", "Französisch", "italiano", "English", "Chinese", "Portuguese"], 1 + Math.floor(r() * 2)) : [];
    const hob = pickN(HOBBIES, 1 + Math.floor(r() * 3));
    mentors.push([
      created, first, last, gender(),
      `${String(1 + Math.floor(r() * 28)).padStart(2, "0")}.${String(1 + Math.floor(r() * 12)).padStart(2, "0")}.${1997 + Math.floor(r() * 7)}`,
      email(first, last), intl ? intl[0] : "Germany", pick(PROGRAMS[f]), SUBJECT[f], intl && r() < 0.5 ? "no" : "yes",
      langs[0] ?? "", langs[1] ?? "", langs[2] ?? "",
      r() < 0.3 ? pick(COUNTRIES)[0] : "",
      hob[0], hob[1] ?? "", hob[2] ?? "",
      r() < 0.7 ? 1 : r() < 0.85 ? 2 : 3,
      day(2026, r() < 0.7 ? 9 : 10, 1 + Math.floor(r() * 28)),
      r() < 0.1 ? "Happy to help with apartment hunting!" : "",
    ]);
  };

  const mentees: unknown[][] = [MENTEE_HEADERS];
  const addMentee = (i: number, created: Date) => {
    const f = fieldOf(i, [6, 8]);
    const c = pick(COUNTRIES);
    const [first, last] = uniqueName(c[2], c[3]);
    const g = gender();
    const langs = [...c[1], ...(r() < 0.3 ? ["Deutsch"] : [])];
    const hob = pickN(HOBBIES, 1 + Math.floor(r() * 3));
    mentees.push([
      created, first, last, g,
      new Date(1998 + Math.floor(r() * 6), Math.floor(r() * 12), 1 + Math.floor(r() * 28)),
      email(first, last), c[0], c[0], pick(UNIS[c[0]] ?? ["University"]),
      r() < 0.35 ? EXCHANGE[f] : pick(PROGRAMS[f]), SUBJECT[f],
      langs[0] ?? "", langs[1] ?? "", langs[2] ?? "",
      r() < 0.25 ? "yes" : "no",
      hob[0], hob[1] ?? "", hob[2] ?? "",
      day(2026, r() < 0.6 ? 9 : 10, 1 + Math.floor(r() * 28)),
      r() < 0.2 ? "yes, I prefer a mentor of the same gender" : "no, I am happy with a mentor of any gender",
      r() < 0.08 ? "I would love to learn some Bavarian!" : "",
    ]);
  };

  // Old round (summer semester 2026): must be filtered out by date.
  for (let i = 0; i < 14; i++) addMentor(i, day(2026, 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 28)));
  for (let i = 0; i < 18; i++) addMentee(i, day(2026, 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 28)));
  // Current round (winter semester 2026/27).
  for (let i = 0; i < 46; i++) addMentor(i * 3 + 1, day(2026, 6 + Math.floor(r() * 3), 1 + Math.floor(r() * 18)));
  for (let i = 0; i < 62; i++) addMentee(i * 7 + 2, day(2026, 5 + Math.floor(r() * 4), 1 + Math.floor(r() * 18)));
  // Two people registered twice: the newer row wins.
  const dup = [...mentees[mentees.length - 3]];
  dup[0] = day(2026, 8, 17);
  dup[19] = "no, I am happy with a mentor of any gender";
  mentees.push(dup);
  const dupM = [...mentors[mentors.length - 5]];
  dupM[0] = day(2026, 8, 16);
  dupM[17] = 2;
  mentors.push(dupM);
  if (opts.late) {
    // Late registrations after the main round (end of August).
    for (let i = 0; i < 5; i++) addMentee(i * 3, day(2026, 9, 2 + i * 4));
    for (let i = 0; i < 2; i++) addMentor(i * 9, day(2026, 9, 5 + i * 6));
  }
  return { mentors, mentees };
}

// ---------------------------------------------------------------- new form: one export for both roles

const formOptions = (name: string) => FORM_FIELDS.find((f) => f.name === name)!.options!;
const formLabel = (name: string, id: string) => formOptions(name).find(([i]) => i === id)![1];

/** Column labels of the new BayernCollab form (src/io/formSpec.ts), as in its export. */
export const FORM_HEADERS = ["Created", ...FORM_FIELDS.map((f) => f.label)];
export const FORM_ROLE = { mentor: formLabel("role", "mentor"), mentee: formLabel("role", "mentee") };
/** "Other program" option of each field, for a demo program that is not in the list of the form. */
const OTHER_PROGRAM: Record<FieldKey, string> = {
  informatics: "Other program at TUM CIT Informatics",
  mathematics: "Other program at TUM CIT Mathematics",
  ece: "Other program at TUM CIT Electrical and Computer Engineering",
};
export const FORM_SAME_GENDER = { yes: formLabel("wantsSameGender", "yes"), no: formLabel("wantsSameGender", "no") };
/** Hobby of the old demo -> hobby of the new form (same first word). */
const formHobby = (h: unknown) => {
  const first = String(h).split("/")[0].trim().toLowerCase();
  return h ? FORM_HOBBIES.find((x) => x.toLowerCase().startsWith(first)) ?? "" : "";
};

/** The demo data as an export of the new form: one file, a role column and a semester column. */
export function makeFormSample(opts: { late?: boolean } = {}): unknown[][] {
  const s = makeSample(opts);
  const semesterOf = (d: unknown) => ((d as Date).getMonth() >= 2 ? "Winter semester 2026/27" : "Summer semester 2026");
  // The form has no subject area question: a program of the list, or "Other program" of the subject area.
  const programOf = (program: unknown, subject: unknown): string => {
    const t = String(subject).toLowerCase();
    const field: FieldKey = t.includes("electrical") ? "ece" : t.includes("math") ? "mathematics" : "informatics";
    return FORM_PROGRAM_FIELD.get(String(program).toLowerCase()) === field ? String(program) : OTHER_PROGRAM[field];
  };
  const genderOf = (v: unknown) => (String(v).startsWith("inter") ? "inter / diverse" : v);
  // One row as {field name: value}, then in the column order of the form.
  const row = (created: unknown, values: Record<string, unknown>) => [created, ...FORM_FIELDS.map((f) => values[f.name] ?? "")];
  const rows: unknown[][] = [];
  for (const [i, r] of s.mentors.slice(1).entries()) {
    rows.push(row(r[0], {
      // Some mentors also wish for a partner of the same gender (asked since the one-page form).
      wantsSameGender: i % 7 === 3 ? FORM_SAME_GENDER.yes : FORM_SAME_GENDER.no,
      role: FORM_ROLE.mentor, semester: semesterOf(r[0]), firstName: r[1], lastName: r[2], gender: genderOf(r[3]),
      email: r[5], nationality: r[6], studyProgram: programOf(r[7], r[8]),
      language1: r[10], language2: r[11], language3: r[12], hobby1: formHobby(r[14]), hobby2: formHobby(r[15]), hobby3: formHobby(r[16]),
      germanSkills: r[9], capacity: r[17], availableFrom: r[18], preferredCountry: r[13], comments: r[19], commitment: "true", consent: "true",
    }));
  }
  for (const r of s.mentees.slice(1)) {
    rows.push(row(r[0], {
      role: FORM_ROLE.mentee, semester: semesterOf(r[0]), firstName: r[1], lastName: r[2], gender: genderOf(r[3]),
      email: r[5], nationality: r[6], studyProgram: programOf(r[9], r[10]),
      language1: r[11], language2: r[12], language3: r[13], hobby1: formHobby(r[15]), hobby2: formHobby(r[16]), hobby3: formHobby(r[17]),
      homeCountry: r[7], homeUniversity: r[8], arrivalDate: r[18], wantsGermanSpeaker: r[14],
      wantsSameGender: String(r[19]).startsWith("yes") ? FORM_SAME_GENDER.yes : FORM_SAME_GENDER.no, comments: r[20], commitment: "true", consent: "true",
    }));
  }
  rows.sort((a, b) => (a[0] as Date).getTime() - (b[0] as Date).getTime());
  return [FORM_HEADERS, ...rows];
}
