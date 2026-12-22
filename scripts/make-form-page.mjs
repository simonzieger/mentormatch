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
const rows = (names, starred = []) =>
  `<table class="wrapped"><colgroup><col /><col /></colgroup><tbody>${names
    .map((n) => {
      const f = byName[n];
      return `<tr><td>${esc(f.label)}${f.required || starred.includes(n) ? ` ${star}` : ""}</td><td><div class="content-wrapper"><p>${field(n)}</p></div></td></tr>`;
    })
    .join("")}</tbody></table>`;

// ---------------------------------------------------------------- steps
//
// The form is a row of panels ("steps"). Only the first is visible at the start; the next ones appear
// as the person answers (ConfiForms rule "Show container", with the reverse rule hiding it again).
// A rule finds its panel by a CSS selector: the panel that contains the anchor of the step (Confluence
// prefixes anchor ids with the page title, hence *=). Not by a field input: an edit dialog of
// "Change your registration" has the same inputs and could take another panel with it.
// If a rule does not work, its panel simply stays visible – the form still works, only less guided.

const anchor = (id) => macro("anchor", [param("", id)]);
// TUM blue title bars; the body keeps the colours of the wiki theme (also dark mode).
const panel = (id, title, body) =>
  macro("panel", [param("title", title), param("titleBGColor", "#3070B3"), param("titleColor", "#FFFFFF"), param("borderColor", "#3070B3")], `<p>${anchor(id)}</p>${body}`);
const sel = (id) => `.panel:has([id*='${id}'])`;
const showWhen = (condition, watched, selectors) =>
  `<p>${macro("confiform-field-definition-rules", [
    param("condition", condition),
    param("action", "Show container"),
    param("actionFieldName", watched),
    param("values2", selectors.join(", ")),
    param("withReverseRule", "true"),
  ])}</p>`;

const STEP = {
  about: sel("cfstepabout"),
  mentor: sel("cfstepmentor"),
  mentee: sel("cfstepmentee"),
  match: sel("cfstepmatch"),
  finish: sel("cfstepfinish"),
};
const roleChosen = "!role:[empty]";
const aboutDone = "!subjectArea:[empty]";
// One step after the other. Each step opens with a select of the step before (selects fire their change
// event reliably; date pickers may not). Role fields cannot be "required" in ConfiForms (the other role
// would be blocked), so the gate question of step 3 is marked with * by hand.
const GATE = { mentor: "capacity", mentee: "wantsGermanSpeaker" };
const stepRules = [
  showWhen(roleChosen, "role", [STEP.about]),
  showWhen(`role:mentor AND ${aboutDone}`, "role,subjectArea", [STEP.mentor]),
  showWhen(`role:mentee AND ${aboutDone}`, "role,subjectArea", [STEP.mentee]),
  showWhen(`!${GATE.mentor}:[empty] OR !${GATE.mentee}:[empty]`, `${GATE.mentor},${GATE.mentee}`, [STEP.match]),
  showWhen("!hobby1:[empty]", "hobby1", [STEP.finish]),
].join("\n");

// ---------------------------------------------------------------- page text

const intro = `<p><strong>Welcome to the CIT Mentoring Programs!</strong> Every semester, students of TUM School of CIT help international students who are new at TUM to get started in Munich – with paperwork, courses, finding your way around, and good company.</p>
<p>There is one program for each subject area: <strong>MINGA</strong> (Informatics), <strong>Buddy</strong> (Mathematics) and <strong>MIX</strong> (Electrical and Computer Engineering). You register here once, and we match you within your subject area.</p>
${macro("info", [param("title", "Registration for the [SEMESTER]: until [DATE]")], `<p>Registering takes about 5 minutes. Answer the first question below – the next questions appear step by step. After you send the form, you get a confirmation email.</p>
<p><strong>Made a mistake or changed your mind?</strong> If you are logged in to this wiki, change your registration at the bottom of this page. Otherwise, just fill in the form again with the same email address – we always use your <strong>last</strong> registration.</p>`)}
<p><strong>How it works</strong></p>
<ol>
<li><strong>Register</strong> with this form by the deadline.</li>
<li><strong>Get your match:</strong> after the deadline we match people with the same subject area and shared interests, and send both of you an email. Registrations after the deadline are matched as long as places are free.</li>
<li><strong>Meet:</strong> get in touch by email right away and meet in person when you are both in Munich. Once a month, there is also a get-together for everybody in the programs.</li>
</ol>
${macro("expand", [param("title", "What does a mentor do?")], `<p>Mentors voluntarily assist their mentee(s) during the first weeks: with administrative matters, study questions, the choice of courses, tips for accommodation, and life in Munich. They can also show their mentees a beer garden, go to a sports match, or join them on a hike. A mentor is not full-time support – the idea is to ease the start at TUM.</p>
<p>For mentors, it is a chance to extend your international network, practise languages and gain intercultural experience – a good preparation for your own stay abroad. After the semester, mentors receive a certificate for their engagement by email.</p>`)}
${macro("expand", [param("title", "What does a mentee do?")], `<p>Mentees are international students who are new at TUM – for a degree or an exchange. You get a TUM student of your subject area who knows how things work here and can answer your questions before and after you arrive: about enrolment and other paperwork, your courses, finding a room, and everyday life in Munich.</p>
<p>What we ask of you: reply to your mentor soon after the matching, tell them when you arrive, and be active yourself – your mentor is a volunteer, not a service desk. If you postpone your start at TUM or cannot take part, please tell us as soon as possible.</p>`)}
${macro("expand", [param("title", "Get-togethers")], `<p>Once a month, we organize a get-together – for example in the Englischer Garten, in a student pub or, in winter, at a Christmas market. It is a chance to meet the other participants of your program. You get the details by email. If you were matched but have not heard from us after the start of the semester, please contact us.</p>`)}
${macro("expand", [param("title", "Good to know about the matching")], `<p>The match is based on what you tell us in this form – see it as a way to tell us whom you would like to meet and what you would like to share. This registration is for the international students of the [SEMESTER] intake; they usually arrive between mid-September and the beginning of October. Even if you are not in Munich yet at that time, please get in touch by email.</p>
<p>We cannot guarantee a match for everybody, because we do not know in advance how many people register. We will let you know the outcome either way.</p>
<p><strong>Postponing your start:</strong> if you postpone your start at TUM after you were matched, please tell us as soon as possible and register again for the next semester. Mentors only sign up for the upcoming semester.</p>`)}
<p><strong>Contact:</strong> ${mail(MINGA)} (MINGA and Buddy) · ${mail(MIX)} (MIX)</p>
<p><br /></p>`;

const commitmentText = `<p>You are expected to spend some time together in person, as much as your schedule allows – especially at the beginning of the semester. Get in touch with your match by email as soon as possible after the matching and be active yourself. Breaks are fine (for example during exams or travels), as long as both of you know about them. Please let us know if you get no response.</p>`;

const privacy = `<p><strong>DECLARATION OF CONSENT<br /></strong>With your permission, your data will be collected, processed, and used for the following purposes: registration and matching of mentors and mentees, and information about events of the Mentoring Programs.<br />The collection, processing, and use of your data take place on a voluntary basis. Your data will be saved for 5 years.<br />Furthermore, you can revoke your consent at any time without any adverse consequences.<br /><br />Please send any notice of cancellation to:<br />Technische Universität München; School of CIT, Boltzmannstrasse 3, 85748 Garching; E-Mail: ${mail(MINGA)} or ${mail(MIX)}<br />In the event of cancellation, your data will be deleted upon receipt of your notice.<br /><a href="https://wiki.tum.de/pages/viewpage.action?pageId=1572938">To the privacy policy of the Wiki system.</a><br />I have read and accept the terms of use of the wiki system.<br /><a href="https://wiki.tum.de/pages/viewpage.action?pageId=38149063">Terms of use</a></p>
<p><strong>DATA CHECK<br /></strong>I have checked my entries and confirm they are complete and correct.</p>`;

// ---------------------------------------------------------------- form layout

const layout = `${field("timestamp")}${field("semester")}
${panel("cfsteprole", "1 · Which describes you?", `<p>${field("role")}</p>
<p><em>Not sure? If you are already enrolled at TUM and know your way around, choose the first option (you will be a <strong>mentor</strong>). If you are just coming to TUM from abroad – for a degree or an exchange – choose the second (you will be a <strong>mentee</strong>).</em></p>`)}
${panel("cfstepabout", "2 · About you", rows(["firstName", "lastName", "gender", "email", "nationality", "subjectArea"]))}
${panel("cfstepmentor", "3 · Helping as a mentor", `<p>As a mentor, you help one to three new international students of your subject area during their first weeks in Munich.</p>
${rows(ROLE_FIELDS("mentor"), [GATE.mentor])}`)}
${panel("cfstepmentee", "3 · Your start at TUM", `<p>As a mentee, you get a TUM student of your subject area who helps you during your first weeks in Munich.</p>
${rows(ROLE_FIELDS("mentee"), [GATE.mentee])}`)}
${panel("cfstepmatch", "4 · What you would like to share", `<p>Languages you would like to speak with your match, most important first – type to search. Everybody speaks English, so you do not need to list it. All optional.</p>
${rows(["language1", "language2", "language3"])}
<p>Up to three hobbies or interests you would like to share in Munich, most important first (at least one). They are grouped by area – Sports, Outdoors, Culture, Creative, Games, Social – and you can type to search. Programming and the like are not listed: you will have plenty of that anyway.</p>
${rows(["hobby1", "hobby2", "hobby3"])}
${rows(["wantsSameGender"])}`)}
${panel("cfstepfinish", "5 · Almost done", `${rows(["comments"])}
${macro("tip", [param("title", "Commitment")], `${commitmentText}<p>${star} ${field("commitment")} I have read the commitment rules and agree to follow them.</p>`)}
${macro("tip", [param("title", "Confirmation and privacy")], `<p>I confirm that my data is correct and complete. I agree to take part in one of the CIT Mentoring Programs, that my email address is forwarded to my match, and to the privacy policy below.</p>
${macro("expand", [param("title", "Privacy policy")], privacy)}<p>${star} ${field("consent")} I agree.</p>`)}`)}`;

// ---------------------------------------------------------------- the whole page

const timestampDefinition = `<p>${macro("confiform-field-definition", [param("fieldName", "timestamp"), param("fieldLabel", "Timestamp"), param("type", "datetime")])}</p>`;

// ---------------------------------------------------------------- mails

const MAIL_DETAILS = `<ul>
<li>You registered as: [entry.role.label]</li>
<li>Name: [entry.firstName] [entry.lastName]</li>
<li>Email: [entry.email]</li>
<li>Subject area: [entry.subjectArea.label]</li>
</ul>`;
const CHANGE_HINT = `<p><strong>Something wrong, or changed your mind?</strong> If you are logged in to this wiki, open the registration page and click <em>Edit</em> under “Change your registration”. Otherwise, just fill in the form again with the same email address – we always use your last registration. Once you have received your match, please write to us instead.</p>`;
const MAIL_END = `<p>Best regards,</p>
<p>-----</p>
<p>Team Mentoring Programs<br />TUM School of CIT<br />${mail(MINGA)} (MINGA and Buddy)<br />${mail(MIX)} (MIX)</p>`;

// ---------------------------------------------------------------- change your registration
//
// Only logged-in people own their entry, so only they can edit it (ConfiForms does not let anonymous
// people edit). The filter shows the entries created by the current user; "!createdBy:[empty]" makes
// sure that a visitor who is not logged in never sees anonymous entries of others.

const OWN_ENTRIES = "createdBy:[entry._user] AND !createdBy:[empty]";
const myRegistration = panel("cfmyregistration", "Already registered? Change your registration", `<p><strong>Logged in to this wiki</strong> (top right)? Your registration appears here – click <em>Edit</em> to change it. You get an email with your new details.</p>
<p><strong>Not logged in, or registered without logging in?</strong> Just fill in the form again with the same email address – we always use your <strong>last</strong> registration.</p>
${macro("confiform-table", [param("formName", FORM_NAME), param("filter", OWN_ENTRIES)],
  ["created", "role", "firstName", "lastName", "email", "subjectArea"].map((n) => field(n)).join("") + macro("confiform-entry-edit", [], "<p><br /></p>"))}`);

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
<p>----- rules: show the next step when the step before is answered -----</p>
${stepRules}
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
<p>thank you for your registration for the CIT Mentoring Programs. Please check your most important details:</p>
${MAIL_DETAILS}
${CHANGE_HINT}
<p>After the registration deadline we match mentors and mentees and write to you with the result. Please note that we cannot always consider all of your preferences for the matching. Thank you for your understanding.</p>
<p>If you can no longer take part (for example, because you postpone your study start), please let us know as soon as possible.</p>
${MAIL_END}`)}
<p>----- email after a change (logged-in people can change their registration below the form) -----</p>
${macro("confiform-ifttt", [
  param("action", "Send Email"),
  param("extras", "confluence@tum.de"),
  param("event", "onModified"),
  // Setting timestamp and semester right after a registration is a change too: no mail for that one.
  param("condition", "!hasChanged(semester):true"),
  param("title", "CIT Mentoring Programs: Registration changed - [entry.firstName] [entry.lastName]"),
  param("who", "[entry.email]"),
], `<p>Dear [entry.firstName],</p>
<p>your registration for the CIT Mentoring Programs was changed. Your details now:</p>
${MAIL_DETAILS}
<p>If you did not make this change, please write to us.</p>
${MAIL_END}`)}
<p><br /></p>`)}${macro("confiform-entry-register", [
  param("formName", FORM_NAME),
  param("registrationMessage", "Thanks! We've registered [entry.firstName] [entry.lastName] and sent a confirmation email to [entry.email]. To change something: logged in, use “Change your registration” below; otherwise just register again with the same email address – your last registration counts."),
  param("embedded", "true"),
  param("atlassian-macro-output-type", "INLINE"),
], layout)}
<p><br /></p>
${myRegistration}
<p><br /></p>`;

writeFileSync("docs/bayerncollab-page.xml", page);
console.log(`docs/bayerncollab-page.xml: ${FORM_FIELDS.length + 1} fields, ${page.length} characters`);
