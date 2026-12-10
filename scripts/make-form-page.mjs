// Writes docs/bayerncollab-page.xml: the new registration page in Confluence storage format,
// ready for the source editor of BayernCollab. Built like the old pages (mentors2018, mentees2018);
// fields come from src/io/formSpec.ts. Run: npm run form-page
import { writeFileSync } from "node:fs";
import { FORM_FIELDS, FORM_SEMESTER, ROLE_FIELDS } from "../src/io/formSpec.ts";

const FORM_NAME = "citmentoring";
const ADMINS = "TUINSBSGV-0CTADMIN, TUINSBSGV-0ALLEINTL";
const SUPER_USERS = "TUINSBSGV-0CTADMIN";
const MINGA = "minga-mentoring.asa@xcit.tum.de";
const MIX = "mix-ece.asa@xcit.tum.de";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const param = (name, value) => `<ac:parameter ac:name="${name}">${esc(value)}</ac:parameter>`;
const macro = (name, params, body) =>
  `<ac:structured-macro ac:name="${name}" ac:schema-version="1">${params.join("")}${body != null ? `<ac:rich-text-body>${body}</ac:rich-text-body>` : ""}</ac:structured-macro>`;
const field = (name) => macro("confiform-field", [param("fieldName", name)]);
const star = `<span style="color:var(--ds-background-accent-red-bolder,#c9372c);">*</span>`;
const mail = (a) => `<a href="mailto:${a}">${a}</a>`;
const byName = Object.fromEntries(FORM_FIELDS.map((f) => [f.name, f]));

/** "false[id=Label|id=Label|]" – the option format of ConfiForms select fields. */
const values = (options) => `false[${options.map(([id, label]) => `${id}=${label.replace(/[|=\]]/g, " ")}`).join("|")}|]`;

const definition = (f) =>
  `<p>${macro("confiform-field-definition", [
    param("fieldName", f.name),
    param("fieldLabel", f.label),
    ...(f.options ? [param("values", values(f.options))] : f.rawValues ? [param("values", f.rawValues)] : []),
    ...(f.type === "select2" ? [param("extras", "label;true")] : []),
    ...(f.description ? [param("fieldDescription", f.description)] : []),
    ...(f.validation ? [param("validationMessage", f.validation[1])] : []),
    param("type", f.type),
    ...(f.required ? [param("required", "true")] : []),
    ...(f.validation ? [param("validation", f.validation[0])] : []),
  ])}</p>`;

/** A table of "label | field" rows, like on the old pages. */
const rows = (names) =>
  `<table class="wrapped"><colgroup><col /><col /></colgroup><tbody>${names
    .map((n) => {
      const f = byName[n];
      return `<tr><td>${esc(f.label)}${f.required ? ` ${star}` : ""}</td><td><div class="content-wrapper"><p>${field(n)}</p></div></td></tr>`;
    })
    .join("")}</tbody></table>`;
/** Role fields: only the field, its question is the description – so both disappear together. */
const roleBlock = (names) => names.map((n) => `<p>${field(n)}</p>`).join("");

/** Show the fields of one role only when that role is chosen (the reverse rule is created by ConfiForms). */
// ConfiForms does not undo a "Show field" rule by itself, so every case has its own rule:
// the chosen role shows its questions and hides the questions of the other role.
const roleRule = (condition, fields, action) =>
  `<p>${macro("confiform-field-definition-rules", [
    param("condition", condition),
    param("fieldName", fields.join(",")),
    param("action", action),
    param("actionFieldName", "role"),
  ])}</p>`;
const other = (role) => (role === "mentor" ? "mentee" : "mentor");
const showFor = (role) =>
  roleRule(`role:${role}`, ROLE_FIELDS(role), "Show field") + "\n" + roleRule(`role:${role}`, ROLE_FIELDS(other(role)), "Hide field");

// ---------------------------------------------------------------- page text (from the old pages)

const intro = `<p><strong>Welcome to the registration form for the MINGA Mentoring Program (TUM CIT Informatics), the Buddy Program (TUM CIT Mathematics) and the MIX Mentoring Program (TUM CIT Electrical and Computer Engineering)!</strong></p>
<p>This form is used for registering as a mentor or as a mentee in one of the above-mentioned programs. Depending on your field of study, you will be matched within the appropriate program.</p>
<p>All fields marked with an asterisk (*) are required. Additional information can be entered at the end of the form. An email confirming your registration will be sent to your email address.</p>
<p><u><strong>What are the Mentoring Programs about?</strong></u></p>
<p>Mentors voluntarily assist their assigned mentee(s) during their stay. This includes, but is not limited to, supporting mentees in administrative matters, study questions, choice of courses, tips for accommodation, adaptation to life in Munich, and further questions.</p>
<p>Mentors can also show their mentees the beautiful beer gardens in Munich, take them to a sports match, or accompany them on a scenic hike. A mentor's function is not to serve as full-time support, but to ease the international student's transition to life at TUM. For mentors, the advantages are obvious: you can extend your international network, polish up your foreign language skills and gain intercultural competences. A mentorship can be a good preparation for a later stay abroad.</p>
<p><u><strong>Get-Togethers</strong></u></p>
<p>As part of the Mentoring Programs, we organize one get-together each month. These events can take place at various locations such as the famous Englischer Garten, student pubs or – during winter – at a Christmas market. These gatherings offer you the opportunity to meet other participants of your program. Information about get-togethers will be sent via email.<br />If you have been successfully matched for the new semester but have not received any information after the semester has started, please contact us (see contact details below).</p>
<p><u><strong>Your Matching</strong></u></p>
<p>The match will be made based on the information you provide, so perceive this form as a way to tell us whom you would like to meet and what you would like to share with your match. This registration matches mentors with international (exchange) students of the [SEMESTER] intake. International (exchange) students usually arrive between mid-September and beginning of October. Even if you are not (yet) in Munich at that time, please make sure to already establish email contact.</p>
<p>Unfortunately, we are unable to guarantee a match for everybody who signs up, as the number of sign-ups is not known in advance. We will inform you about the outcome regardless. Registrations after the deadline are matched as long as places are free.</p>
<p><u><strong>Commitment</strong></u></p>
<p>You are expected to spend some time together (in person), as much as your schedule allows it, especially at the beginning of the semester. Get in touch with your match via email as soon as possible after the matching and be active yourself. There might be some breaks in the communication (e.g. during examination period or travelling time), but make sure that both sides of the Mentoring Match know about it. Please let us know if you receive no response.</p>
<p><strong>Important for mentees:</strong> In case you postpone your TUM study start but have already been matched, please inform us as soon as possible about your withdrawal. You have to apply again for the next semester. Mentors only sign up for the upcoming semester and usually don't have the capacities to support you later.</p>
<p><strong>Certificate for mentors:</strong> After the semester, mentors receive a certificate for their engagement by email.</p>
<p><u><strong>Application Deadline</strong></u></p>
<p><strong>For [SEMESTER]: [DATE]</strong></p>
<p><u><strong>Contact Details</strong></u></p>
<ul>
<li>${mail(MINGA)} for the MINGA Mentoring Program &amp; Mathematics Buddy Program</li>
<li>${mail(MIX)} for the MIX Mentoring Program</li>
</ul>
<p>We are looking forward to your participation! <ac:emoticon ac:name="slightly smiling face" ac:emoji-id="1f642" /></p>
<p><br /></p>`;

const privacy = `<p><strong>DECLARATION OF CONSENT<br /></strong>With your permission, your data will be collected, processed, and used for the following purposes: registration and matching of mentors and mentees, and information about events of the Mentoring Programs.<br />The collection, processing, and use of your data take place on a voluntary basis. Your data will be saved for 5 years.<br />Furthermore, you can revoke your consent at any time without any adverse consequences.<br /><br />Please send any notice of cancellation to:<br />Technische Universität München; School of CIT, Boltzmannstrasse 3, 85748 Garching; E-Mail: ${mail(MINGA)} or ${mail(MIX)}<br />In the event of cancellation, your data will be deleted upon receipt of your notice.<br /><a href="https://wiki.tum.de/pages/viewpage.action?pageId=1572938">To the privacy policy of the Wiki system.</a><br />I have read and accept the terms of use of the wiki system.<br /><a href="https://wiki.tum.de/pages/viewpage.action?pageId=38149063">Terms of use</a></p>
<p><strong>DATA CHECK<br /></strong>I have checked my entries and confirm they are complete and correct.</p>`;

// ---------------------------------------------------------------- form layout

const layout = `${field("timestamp")}${field("semester")}
<p><strong>Your role</strong></p>
${rows(["role"])}
<hr />
<p><strong>Personal information</strong></p>
${rows(["firstName", "lastName", "gender", "email", "nationality"])}
<hr />
<p><strong>Academic details</strong></p>
${rows(["studyProgram"])}
<hr />
<p><strong>Language skills</strong></p>
<p>We expect all applicants to have a sufficient knowledge of English and do not consider English skills for matching. Please indicate up to 3 languages, <strong>in descending order of priority</strong>, that you would like to speak with your match. You may skip one or more of these fields.</p>
${rows(["language1", "language2", "language3"])}
<hr />
<p><strong>Hobbies and interests</strong></p>
<p>Indicate up to 3 hobbies or interests (at least 1), <strong>in descending order of priority</strong>, that you can imagine to share and practice with your match in Munich. Hobbies are grouped together into interest areas.<br />For Informatics students: we do not list hobbies like programming, hacking, etc. as we belong to the subject area of Informatics – rest assured that you will have ample opportunity to practice computer science-related hobbies and skills anyway.</p>
${rows(["hobby1", "hobby2", "hobby3"])}
<hr />
<p><strong>Availability and wishes</strong></p>
${roleBlock(ROLE_FIELDS("mentor"))}
${roleBlock(ROLE_FIELDS("mentee"))}
${rows(["wantsSameGender"])}
<hr />
<p><strong>Additional comments</strong></p>
${rows(["comments"])}
<p><br /></p>
${macro("tip", [param("title", "I have read the commitment rules above and agree to follow them.")], `<p>${star} ${field("commitment")}</p>`)}
${macro("tip", [param("title", "I confirm that the data I filled in is correct and complete. I have read the information carefully and agree to take part in one of the above-mentioned Mentoring Programs. I agree that my email address is forwarded to my match. I agree with the following privacy policy.")],
  `${macro("expand", [param("title", "Privacy policy")], privacy)}<p>${star} ${field("consent")}</p>`)}`;

// ---------------------------------------------------------------- the whole page

const timestampDefinition = `<p>${macro("confiform-field-definition", [param("fieldName", "timestamp"), param("fieldLabel", "Timestamp"), param("type", "datetime")])}</p>`;

const page = `${intro}
${macro("confiform", [
  param("additionalFormAdmins", ADMINS),
  param("anonymousInput", "true"),
  param("formSuperUsers", SUPER_USERS),
  param("lockedMessage", "The form is currently locked. You're welcome to register again next semester."),
  param("formName", FORM_NAME),
  param("secureStorage", "true"),
  param("showOnlyOwnRecords", "true"),
  param("registrationFormTitle", "CIT Mentoring Programs: Registration"),
], `<p>Field definitions</p>
${timestampDefinition}
${FORM_FIELDS.map(definition).join("\n")}
<p>----- rules: show the questions of the chosen role -----</p>
${showFor("mentor")}
${showFor("mentee")}
${roleRule("role:[empty]", [...ROLE_FIELDS("mentor"), ...ROLE_FIELDS("mentee")], "Hide field")}
<p>----- timestamp and semester: set for each new entry, not shown in the form. Change the semester here every semester. -----</p>
${macro("confiform-ifttt", [param("extras4", "true"), param("action", "Create ConfiForms Entry"), param("event", "onCreated"), param("title", `entryId=[entry.id]&timestamp.timestamp=[now]&semester=${FORM_SEMESTER}`)], "<p><br /></p>")}
<p>${macro("confiform-field-definition-rules", [param("fieldName", "timestamp,semester"), param("action", "Hide field")])}</p>
<p>----- confirmation email -----</p>
${macro("confiform-ifttt", [
  param("action", "Send Email"),
  param("extras", "confluence@tum.de"),
  param("event", "onCreated"),
  param("title", "CIT Mentoring Programs: Registration - [entry.firstName] [entry.lastName]"),
  param("who", "[entry.email]"),
], `<p>Dear [entry.firstName],</p>
<p>thank you for your registration as a [entry.role.label] in the CIT Mentoring Programs. Please check your most important details:</p>
<ul>
<li>Name: [entry.firstName] [entry.lastName]</li>
<li>Email: [entry.email]</li>
<li>TUM study program: [entry.studyProgram.label]</li>
</ul>
<p>If something is wrong, please write to us – do not register a second time.</p>
<p>After the registration deadline we match mentors and mentees and write to you with the result. Please note that we cannot always consider all of your preferences for the matching. Thank you for your understanding.</p>
<p>If you can no longer take part (for example, because you postpone your study start), please let us know as soon as possible.</p>
<p>Best regards,</p>
<p>-----</p>
<p>Team Mentoring Programs<br />TUM School of CIT<br />${mail(MINGA)} (MINGA and Buddy)<br />${mail(MIX)} (MIX)</p>`)}
<p><br /></p>`)}${macro("confiform-entry-register", [
  param("formName", FORM_NAME),
  param("registrationMessage", "Thanks! We've registered [entry.firstName] [entry.lastName] and sent a confirmation email to [entry.email]."),
  param("embedded", "true"),
  param("atlassian-macro-output-type", "INLINE"),
], layout)}
<p><br /></p>`;

writeFileSync("docs/bayerncollab-page.xml", page);
console.log(`docs/bayerncollab-page.xml: ${FORM_FIELDS.length + 1} fields, ${page.length} characters`);
