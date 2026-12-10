/**
 * The new BayernCollab registration form: one ConfiForms form for mentors and mentees,
 * built on the two old pages (mentors2018, mentees2018) and their texts.
 * Single source for the page (scripts/make-form-page.mjs writes docs/bayerncollab-page.xml),
 * the demo export and the tests. Option ids are readable words, so the export can be read
 * whether ConfiForms writes the ids or the labels.
 */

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

/** TUM study programs of the old forms (the mentee list, with the exchange options). */
export const FORM_STUDY_PROGRAMS = [
  "MSc Informatics", "MSc Informatics: Games Engineering", "MSc Data Engineering and Analytics", "MSc Information Systems",
  "MSc Biomedical Computing", "MSc Robotics Cognition Intelligence", "MSc Computational Science and Engineering",
  "MSc Software Engineering", "MSc Bioinformatics", "BSc Informatics", "BSc Information Systems", "BSc Informatics: Games Engineering",
  "BSc Bioinformatics", "BSc Mathematics", "MSc Mathematics", "MSc Mathematical Finance and Actuarial Science",
  "MSc Mathematics in Data Science", "MSc Mathematics in Operations Research", "MSc Mathematics in Science and Engineering",
  "MSc Microelectronics and Chip Design", "BSc Electrical and Computer Engineering", "MSc Electrical and Computer Engineering",
  "Exchange studies at TUM CIT Informatics", "Exchange studies at TUM CIT Mathematics",
  "Exchange studies at TUM CIT Electrical and Computer Engineering",
];

/** The only option of the semester field. Change it every semester (see docs/BAYERNCOLLAB-FORM.md). */
export const FORM_SEMESTER: [string, string] = ["winter-2026-27", "Winter semester 2026/27"];

/** Country list of the existing data page in BayernCollab (same as on the old forms). */
const COUNTRIES = "[72349463|countryformdatapage|countrydatapage|true|false|]";

const yesNo: [string, string][] = [["yes", "yes"], ["no", "no"]];
const languages = withIds(FORM_LANGUAGES);
const hobbies = withIds(FORM_HOBBIES);

export const FORM_FIELDS: FormField[] = [
  // ---- for everybody
  { name: "role", label: "I register as", type: "select", for: "both", required: true, options: [["mentor", "Mentor"], ["mentee", "Mentee"]],
    description: "Mentor: you study at TUM and want to help. Mentee: you are an international student coming to TUM. The questions for your role appear below." },
  { name: "semester", label: "Semester", type: "select", for: "both", required: true, options: [FORM_SEMESTER] },
  { name: "firstName", label: "First name(s)", type: "text", for: "both", required: true,
    description: "Please enter your first name(s) as it appears (they appear) in your passport." },
  { name: "lastName", label: "Family name (last name, surname)", type: "text", for: "both", required: true,
    description: "Please enter your family name as it appears in your passport." },
  { name: "gender", label: "Gender", type: "select", for: "both", required: true, options: [["female", "female"], ["male", "male"], ["diverse", "inter / diverse"]] },
  { name: "birthYear", label: "Year of birth", type: "text", for: "both", required: true,
    validation: ["^(19|20)[0-9][0-9]$", "Please enter the year with four digits, e.g. 2001."] },
  { name: "email", label: "Email", type: "text", for: "both", required: true,
    description: "This address will be used for all Mentoring correspondence. Please make sure you provide a working address. Your match will receive this address in order to contact you.",
    validation: ["^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", "Please enter a valid email address."] },
  { name: "nationality", label: "Nationality", type: "smartselect2", for: "both", required: true, rawValues: COUNTRIES },
  { name: "studyProgram", label: "TUM study program", type: "select2", for: "both", required: true, options: withIds(FORM_STUDY_PROGRAMS),
    description: "Mentees: please indicate your prospective study program at TUM." },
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
  { name: "wantsSameGender", label: "Gender match", type: "select", for: "mentee", options: [
    ["yes", "yes, I prefer a mentor of the same gender"], ["no", "no, I am happy with a mentor of any gender"],
  ], description: "Would you prefer a mentor of your gender? Depending on availability, we may or may not be able to consider your wish." },
  // ---- for everybody
  { name: "comments", label: "Additional information", type: "textarea", for: "both",
    description: "Do you have any further comments or wishes? Please note that we may or may not be able to address your remarks." },
  { name: "commitment", label: "Commitment", type: "checkbox", for: "both", required: true },
  { name: "consent", label: "Confirmation", type: "checkbox", for: "both", required: true },
];

/** Fields that only one role sees. */
export const ROLE_FIELDS = (role: "mentor" | "mentee") => FORM_FIELDS.filter((f) => f.for === role).map((f) => f.name);
