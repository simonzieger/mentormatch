/**
 * The new BayernCollab registration form: one ConfiForms form for mentors and mentees,
 * built on the two old pages (mentors2018, mentees2018) and their texts.
 * Single source for the page (scripts/make-form-page.mjs writes docs/bayerncollab-page.xml),
 * the demo export and the tests. Option ids are readable words, so the export can be read
 * whether ConfiForms writes the ids or the labels.
 */

import type { Field } from "../engine/types";

export type FormFieldType = "text" | "select" | "select2" | "smartselect2" | "date" | "datetime" | "textarea" | "checkbox";
export type FormFor = "both" | "mentor" | "mentee";

export interface FormField {
  /** ConfiForms field name (no spaces). */
  name: string;
  label: string;
  type: FormFieldType;
  for: FormFor;
  required?: boolean;
  /** Options of a select: [id, label]. */
  options?: [string, string][];
  /** A ConfiForms "values" text as is (e.g. the country list of the data page). */
  rawValues?: string;
  /** Help text under the field. Role fields carry their question here: it is hidden with the field. */
  description?: string;
  /** Regular expression the value must match, and the message if not. */
  validation?: [string, string];
  /** Not shown in the form: set automatically when an entry is created (timestamp, semester). */
  auto?: boolean;
}

/** Readable id from a label: "board games / chess" -> "board-games-chess". */
export const optionId = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const withIds = (labels: string[]): [string, string][] => labels.map((l) => [optionId(l), l]);

export const FORM_LANGUAGES = [
  "Arabic", "Bengali", "Bulgarian", "Catalan", "Chinese", "Croatian", "Czech", "Danish", "Dutch", "Finnish", "French",
  "German", "Greek", "Hebrew", "Hindi", "Hungarian", "Indonesian", "Italian", "Japanese", "Korean", "Malay", "Marathi",
  "Norwegian", "Persian", "Polish", "Portuguese", "Romanian", "Russian", "Serbian", "Slovak", "Spanish", "Swahili",
  "Swedish", "Tamil", "Telugu", "Thai", "Turkish", "Ukrainian", "Urdu", "Vietnamese", "Other",
];

/** The hobby list of the old mentee form (mentors had a separate list on a data page). */
export const FORM_HOBBIES = [
  "adventure sports / rafting / paintball / paragliding", "astronomy", "athletics / gymnastics / calisthenics",
  "badminton / tennis / table tennis / squash", "board games / chess / card games", "cinema / movies / series",
  "classical concerts / jazz / opera", "climbing / bouldering", "collecting / numismatics / philately", "comics / anime / manga",
  "computer / video games", "cooking / baking / food", "dancing", "fitness / gym / bodybuilding / crossfit", "football / soccer",
  "hiking / trekking / backpacking / mountaineering / camping", "knitting / crochet / fashion / sewing / crafts / DIY",
  "learning languages / cultures / TalkTUM Language Café", "listening to music / concerts", "martial arts",
  "museums / history / art / architecture", "nature / picnics / botanics", "other sports", "painting / sketching / drawing / calligraphy",
  "partying / going out / clubbing / nightlife / bars", "photography", "playing an instrument / making music / playing in a band",
  "politics / philosophy / debating", "reading / poetry", "role playing", "running / jogging", "singing / choir",
  "skiing / snowboarding / winter sports", "swimming / water sports", "theater / drama / acting", "travelling / tourism / sightseeing / city trips",
  "volleyball / beach volleyball / basketball", "volunteering", "watching sports", "yoga / meditation",
];

/**
 * TUM study programs and the field of each. The form asks mentors for their program (not mentees);
 * the subject area is its own question. The map also reads older exports, which had the exchange options.
 */
const PROGRAMS: [string, Field][] = [
  ["MSc Informatics", "informatics"], ["MSc Informatics: Games Engineering", "informatics"],
  ["MSc Data Engineering and Analytics", "informatics"], ["MSc Information Systems", "informatics"],
  ["MSc Biomedical Computing", "informatics"], ["MSc Robotics Cognition Intelligence", "informatics"],
  ["MSc Computational Science and Engineering", "informatics"], ["MSc Software Engineering", "informatics"],
  ["MSc Bioinformatics", "informatics"], ["BSc Informatics", "informatics"], ["BSc Information Systems", "informatics"],
  ["BSc Informatics: Games Engineering", "informatics"], ["BSc Bioinformatics", "informatics"],
  ["BSc Mathematics", "mathematics"], ["MSc Mathematics", "mathematics"], ["MSc Mathematical Finance and Actuarial Science", "mathematics"],
  ["MSc Mathematics in Data Science", "mathematics"], ["MSc Mathematics in Operations Research", "mathematics"],
  ["MSc Mathematics in Science and Engineering", "mathematics"],
  ["MSc Microelectronics and Chip Design", "ece"], ["BSc Electrical and Computer Engineering", "ece"], ["MSc Electrical and Computer Engineering", "ece"],
];
const EXCHANGE: [string, Field][] = [
  ["Exchange studies at TUM CIT Informatics", "informatics"], ["Exchange studies at TUM CIT Mathematics", "mathematics"],
  ["Exchange studies at TUM CIT Electrical and Computer Engineering", "ece"],
];
export const FORM_STUDY_PROGRAMS = [...PROGRAMS.map(([p]) => p), "Other program"];
/** Study program (folded, as label or option id) -> field. */
export const FORM_PROGRAM_FIELD = new Map<string, Field>(
  [...PROGRAMS, ...EXCHANGE].flatMap(([p, f]) => [[p.toLowerCase(), f], [optionId(p), f]] as [string, Field][]),
);

/** Value of the semester field, set automatically for each new entry. Change it every semester (see docs/BAYERNCOLLAB-FORM.md). */
export const FORM_SEMESTER = "winter-2026-27";

/** Country list of the existing data page in BayernCollab (same as on the old forms). */
const COUNTRIES = "[72349463|countryformdatapage|countrydatapage|true|false|]";

const yesNo: [string, string][] = [["yes", "yes"], ["no", "no"]];
const languages = withIds(FORM_LANGUAGES);
const hobbies = withIds(FORM_HOBBIES);

export const FORM_FIELDS: FormField[] = [
  // ---- for everybody
  { name: "role", label: "I register as", type: "select", for: "both", required: true, options: [["mentor", "Mentor"], ["mentee", "Mentee"]],
    description: "Mentor: you study at TUM and want to help. Mentee: you are an international student coming to TUM. The questions for your role appear below." },
  { name: "semester", label: "Semester", type: "text", for: "both", auto: true },
  { name: "firstName", label: "First name(s)", type: "text", for: "both", required: true,
    description: "Please enter your first name(s) as it appears (they appear) in your passport." },
  { name: "lastName", label: "Family name (last name, surname)", type: "text", for: "both", required: true,
    description: "Please enter your family name as it appears in your passport." },
  { name: "gender", label: "Gender", type: "select", for: "both", required: true, options: [["female", "female"], ["male", "male"], ["diverse", "inter / diverse"]] },
  { name: "email", label: "Email", type: "text", for: "both", required: true,
    description: "This address will be used for all Mentoring correspondence. Please make sure you provide a working address. Your match will receive this address in order to contact you.",
    validation: ["^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", "Please enter a valid email address."] },
  { name: "nationality", label: "Nationality", type: "smartselect2", for: "both", required: true, rawValues: COUNTRIES },
  { name: "subjectArea", label: "Subject area affiliation", type: "select", for: "both", required: true, options: [
    ["informatics", "Informatics (Computer Science)"], ["mathematics", "Mathematics"], ["ece", "Electrical and Computer Engineering"],
  ], description: "Please indicate your field of study, so that you will be matched with the appropriate program." },
  { name: "language1", label: "Language 1", type: "select", for: "both", options: languages },
  { name: "language2", label: "Language 2", type: "select", for: "both", options: languages },
  { name: "language3", label: "Language 3", type: "select", for: "both", options: languages },
  { name: "hobby1", label: "Hobby 1", type: "select", for: "both", required: true, options: hobbies },
  { name: "hobby2", label: "Hobby 2", type: "select", for: "both", options: hobbies },
  { name: "hobby3", label: "Hobby 3", type: "select", for: "both", options: hobbies },
  // ---- only for mentors (shown when "I register as" is Mentor)
  { name: "studyProgram", label: "TUM study program", type: "select2", for: "mentor", options: withIds(FORM_STUDY_PROGRAMS),
    description: "TUM study program: the program you are currently enrolled in." },
  { name: "germanSkills", label: "German skills", type: "select", for: "mentor", options: yesNo,
    description: "German skills: are they good enough to converse with a mentee learning German?" },
  { name: "capacity", label: "Mentoring capacities", type: "select", for: "mentor", options: [["1", "1"], ["2", "2"], ["3", "3"]],
    description: "Mentoring capacities: can you support one, two or three mentees?" },
  { name: "availableFrom", label: "Availability", type: "date", for: "mentor",
    description: "Availability: the date from which on you will be in Munich for your mentee (actual date, not start of semester). If unclear, please provide your best guess. We expect you to be in contact with your mentee via email right after the matching." },
  { name: "preferredCountry", label: "Preferred mentee country", type: "smartselect2", for: "mentor", rawValues: COUNTRIES,
    description: "Preferred mentee country (optional): depending on availability, we may or may not be able to consider your wish. We expect you to be open to support mentees of any nationality." },
  // ---- only for mentees (shown when "I register as" is Mentee)
  { name: "homeCountry", label: "Country of home university", type: "smartselect2", for: "mentee", rawValues: COUNTRIES,
    description: "Country of your home university" },
  { name: "homeUniversity", label: "Home university", type: "text", for: "mentee",
    description: "Home university: the official name of your home university or the university of your first degree (as on your transcript)." },
  { name: "arrivalDate", label: "Arrival date", type: "date", for: "mentee",
    description: "Arrival date: your actual arrival date in Germany, not the start of the semester. If unclear, please provide your best guess." },
  { name: "wantsGermanSpeaker", label: "German speaking mentor preference", type: "select", for: "mentee", options: yesNo,
    description: "Would you prefer a German-speaking mentor? We may or may not be able to consider your wish depending on the language skills of our mentors." },
  // ---- for everybody (shown after the role questions)
  { name: "wantsSameGender", label: "Gender match", type: "select", for: "both", options: [
    ["yes", "yes, I prefer a match of the same gender"], ["no", "no, I am happy with a match of any gender"],
  ], description: "Depending on availability, we may or may not be able to consider your wish." },
  { name: "comments", label: "Additional information", type: "textarea", for: "both",
    description: "Do you have any further comments or wishes? Please note that we may or may not be able to address your remarks." },
  { name: "commitment", label: "Commitment", type: "checkbox", for: "both", required: true },
  { name: "consent", label: "Confirmation", type: "checkbox", for: "both", required: true },
];

/** Fields that only one role sees. */
export const ROLE_FIELDS = (role: "mentor" | "mentee") => FORM_FIELDS.filter((f) => f.for === role).map((f) => f.name);
