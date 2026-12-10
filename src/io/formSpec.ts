/**
 * The new BayernCollab registration form: one ConfiForms form for mentors and mentees.
 * Single source for the page (scripts/make-form-page.mjs writes docs/bayerncollab-page.xml),
 * the demo export and the tests. Option ids are readable words, so the export can be read
 * whether ConfiForms writes the ids or the labels.
 */

export type FormFieldType = "text" | "select" | "date" | "textarea";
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
  description?: string;
  /** Regular expression the value must match, and the message if not. */
  validation?: [string, string];
}

/** One option whose id and label are the same text. */
const same = (xs: string[]): [string, string][] => xs.map((x) => [x, x]);
/** Readable id from a label: "board games / chess" -> "board-games-chess". */
export const optionId = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const FORM_LANGUAGES = [
  "Arabic", "Bengali", "Bulgarian", "Catalan", "Chinese", "Croatian", "Czech", "Danish", "Dutch", "Finnish", "French",
  "German", "Greek", "Hebrew", "Hindi", "Hungarian", "Indonesian", "Italian", "Japanese", "Korean", "Malay", "Marathi",
  "Norwegian", "Persian", "Polish", "Portuguese", "Romanian", "Russian", "Serbian", "Slovak", "Spanish", "Swahili",
  "Swedish", "Tamil", "Telugu", "Thai", "Turkish", "Ukrainian", "Urdu", "Vietnamese", "Other",
];

export const FORM_HOBBIES = [
  "adventure sports / rafting / paragliding", "astronomy", "athletics / gymnastics / calisthenics",
  "badminton / tennis / table tennis / squash", "board games / chess / card games", "cinema / movies / series",
  "classical concerts / jazz / opera", "climbing / bouldering", "comics / anime / manga", "computer / video games",
  "cooking / baking / food", "dancing", "fitness / gym", "football / soccer", "hiking / trekking / camping",
  "learning languages / cultures", "listening to music / concerts", "museums / history / art / architecture",
  "nature / picnics / botanics", "partying / going out / nightlife", "photography", "playing an instrument / making music",
  "reading / poetry", "running / jogging", "skiing / snowboarding / winter sports", "swimming / water sports",
  "travelling / sightseeing / city trips", "volleyball / basketball", "yoga / meditation",
];

/** The only option of the semester field. Change it every semester (see docs/BAYERNCOLLAB-FORM.md). */
export const FORM_SEMESTER: [string, string] = ["winter-2026-27", "Winter semester 2026/27"];

const yesNo: [string, string][] = [["yes", "yes"], ["no", "no"]];
const languages = FORM_LANGUAGES.map((l): [string, string] => [optionId(l), l]);
const hobbies = FORM_HOBBIES.map((h): [string, string] => [optionId(h), h]);

export const FORM_FIELDS: FormField[] = [
  { name: "role", label: "I register as", type: "select", for: "both", required: true, options: [
    ["mentor", "Mentor – I study at TUM and want to help"],
    ["mentee", "Mentee – I am an international student coming to TUM"],
  ] },
  { name: "semester", label: "Semester", type: "select", for: "both", required: true, options: [FORM_SEMESTER] },
  { name: "subjectArea", label: "Subject area", type: "select", for: "both", required: true, options: [
    ["informatics", "Informatics (MINGA)"],
    ["mathematics", "Mathematics (Buddy)"],
    ["ece", "Electrical and Computer Engineering (MIX)"],
  ] },
  { name: "firstName", label: "First name(s)", type: "text", for: "both", required: true },
  { name: "lastName", label: "Family name", type: "text", for: "both", required: true },
  { name: "email", label: "Email", type: "text", for: "both", required: true,
    description: "We send the match to this address – please check it.",
    validation: ["^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", "Please enter a valid email address."] },
  { name: "gender", label: "Gender", type: "select", for: "both", required: true, options: [
    ["female", "female"], ["male", "male"], ["diverse", "diverse"], ["not-said", "prefer not to say"],
  ] },
  { name: "birthYear", label: "Year of birth", type: "text", for: "both",
    validation: ["^(19|20)[0-9][0-9]$", "Please enter the year with four digits, e.g. 2001."] },
  { name: "nationality", label: "Nationality", type: "text", for: "both", required: true },
  { name: "studyProgram", label: "TUM study program", type: "text", for: "both", required: true, description: "e.g. MSc Informatics" },
  { name: "level", label: "Level", type: "select", for: "both", required: true, options: [
    ["bachelor", "Bachelor"], ["master", "Master"], ["exchange", "Exchange"],
  ] },
  { name: "language1", label: "Language 1", type: "select", for: "both", options: languages, description: "Languages you speak besides English" },
  { name: "language2", label: "Language 2", type: "select", for: "both", options: languages },
  { name: "language3", label: "Language 3", type: "select", for: "both", options: languages },
  { name: "hobby1", label: "Hobby 1", type: "select", for: "both", required: true, options: hobbies },
  { name: "hobby2", label: "Hobby 2", type: "select", for: "both", options: hobbies },
  { name: "hobby3", label: "Hobby 3", type: "select", for: "both", options: hobbies },
  { name: "germanSkills", label: "Do you speak German?", type: "select", for: "mentor", options: yesNo },
  { name: "capacity", label: "How many mentees can you support?", type: "select", for: "mentor", options: same(["1", "2", "3"]) },
  { name: "availableFrom", label: "In Munich from", type: "date", for: "mentor", description: "From when can you meet your mentee?" },
  { name: "preferredCountry", label: "Preferred mentee country", type: "text", for: "mentor", description: "optional" },
  { name: "homeCountry", label: "Country of home university", type: "text", for: "mentee" },
  { name: "homeUniversity", label: "Home university", type: "text", for: "mentee" },
  { name: "arrivalDate", label: "Arrival date", type: "date", for: "mentee" },
  { name: "wantsGermanSpeaker", label: "Would you prefer a German-speaking mentor?", type: "select", for: "mentee", options: yesNo },
  { name: "wantsSameGender", label: "Would you prefer a mentor of your gender?", type: "select", for: "mentee", options: [
    ["yes", "Yes, I prefer a mentor of my gender"], ["no", "No, any gender is fine"],
  ] },
  { name: "comments", label: "Additional comments", type: "textarea", for: "both" },
  { name: "consent", label: "Consent", type: "select", for: "both", required: true, options: [
    ["agree", "I agree that my data is used as described on this page."],
  ] },
];
