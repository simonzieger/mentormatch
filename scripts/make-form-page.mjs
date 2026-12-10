// Writes docs/bayerncollab-page.xml: the new registration page in Confluence storage format,
// ready for the source editor of BayernCollab. Fields come from src/io/formSpec.ts.
// Run: npm run form-page
import { writeFileSync } from "node:fs";
import { FORM_FIELDS } from "../src/io/formSpec.ts";

// Groups that may see and export all entries (same as on the other CIT forms – check before saving the page).
const ADMIN_GROUP = "TUINSBSGV-0ALLEINTL";
const FORM_NAME = "citmentoring";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const param = (name, value) => `<ac:parameter ac:name="${name}">${esc(value)}</ac:parameter>`;
const macro = (name, params, body) =>
  `<ac:structured-macro ac:name="${name}" ac:schema-version="1">${params.join("")}${body != null ? `<ac:rich-text-body>${body}</ac:rich-text-body>` : ""}</ac:structured-macro>`;

/** "false[id=Label|id=Label|]" – the option format of ConfiForms select fields. */
const values = (options) => `false[${options.map(([id, label]) => `${id}=${label.replace(/[|=\]]/g, " ")}`).join("|")}|]`;

const fieldRow = (f) =>
  `<tr><td>${esc(f.label)}${f.required ? "*" : ""}</td><td><div class="content-wrapper"><p>${macro("confiform-field", [param("fieldName", f.name)])}</p></div></td><td>${f.description ? esc(f.description) : "<br />"}</td></tr>`;
const section = (title) => `<tr><th colspan="3">${esc(title)}</th></tr>`;

const definition = (f) =>
  `<p>${macro("confiform-field-definition", [
    param("fieldName", f.name),
    param("fieldLabel", f.label),
    ...(f.options ? [param("values", values(f.options))] : []),
    ...(f.description ? [param("fieldDescription", f.description)] : []),
    ...(f.validation ? [param("validationMessage", f.validation[1])] : []),
    param("type", f.type),
    ...(f.required ? [param("required", "true")] : []),
    ...(f.validation ? [param("validation", f.validation[0])] : []),
  ])}</p>`;

const both = FORM_FIELDS.filter((f) => f.for === "both" && f.name !== "comments" && f.name !== "consent");
const mentorOnly = FORM_FIELDS.filter((f) => f.for === "mentor");
const menteeOnly = FORM_FIELDS.filter((f) => f.for === "mentee");
const last = FORM_FIELDS.filter((f) => f.name === "comments" || f.name === "consent");

const intro = `<p>International students who start at the TUM School of Computation, Information and Technology get a TUM student as their mentor. The mentor helps with the first steps in Munich: finding the way on campus, everyday questions, and meeting people.</p>
<table class="wrapped"><tbody>
<tr><th>Program</th><th>Subject area</th><th>Contact</th></tr>
<tr><td>MINGA Mentoring</td><td>Informatics</td><td><a href="mailto:minga-mentoring.asa@xcit.tum.de">minga-mentoring.asa@xcit.tum.de</a></td></tr>
<tr><td>Buddy Program</td><td>Mathematics</td><td><a href="mailto:minga-mentoring.asa@xcit.tum.de">minga-mentoring.asa@xcit.tum.de</a></td></tr>
<tr><td>MIX Mentoring</td><td>Electrical and Computer Engineering</td><td><a href="mailto:mix-ece.asa@xcit.tum.de">mix-ece.asa@xcit.tum.de</a></td></tr>
</tbody></table>
<h3>How it works</h3>
<ol>
<li>Register below – as a mentor or as a mentee. It takes about 5 minutes.</li>
<li>After the registration deadline we match mentors and mentees of the same subject area, and consider languages, hobbies and your wishes.</li>
<li>You get an email with your match. The mentor writes first.</li>
<li>You can still register after the deadline. We match late registrations as long as mentors are free.</li>
</ol>
<p><strong>Registration deadline for the [SEMESTER]: [DATE]</strong></p>
<p><strong>Privacy:</strong> We use your data only to find a match and to invite you to our events. Your match gets your name, email address and study program. [LINK TO THE PRIVACY NOTICE]</p>
<p>Questions, or you want to withdraw? Write to the address of your program.</p>
<p><br /></p>`;

const register = macro("confiform-entry-register", [param("type", "Embedded")],
  `<table class="wrapped"><tbody>
${both.map(fieldRow).join("\n")}
${section("Only for mentors")}
${mentorOnly.map(fieldRow).join("\n")}
${section("Only for mentees")}
${menteeOnly.map(fieldRow).join("\n")}
${section("For everybody")}
${last.map(fieldRow).join("\n")}
</tbody></table>
<p> *required entries</p>`);

const confirmation = macro("confiform-ifttt", [
  param("action", "Send Email"),
  param("extras", "confluence@tum.de"),
  param("event", "onCreated"),
  param("title", "Your registration for the CIT Mentoring Programs"),
  param("who", "[entry.email]"),
], `<p>Dear [entry.firstName],</p>
<p>thank you for your registration for the CIT Mentoring Programs (MINGA · Buddy · MIX). We match mentors and mentees after the registration deadline and will write to you then.</p>
<p>If something changes – for example, you can no longer take part – please write to the address of your program.</p>
<p>Best regards,<br />Your CIT Mentoring Team</p>`);

const page = `${intro}
${macro("confiform", [
  param("additionalFormAdmins", ADMIN_GROUP),
  param("formSuperUsers", ADMIN_GROUP),
  param("formName", FORM_NAME),
  param("secureStorage", "true"),
  param("showOnlyOwnRecords", "true"),
], `<p>ANSICHT:</p>
${register}
<p><br /></p>
<p>DEFINITIONEN (not shown on the page – the fields and their options):</p>
${FORM_FIELDS.map(definition).join("\n")}
<p><br /></p>
<p>Bestätigungs-Email (sent after each registration):</p>
${confirmation}
<p><br /></p>`)}
`;

writeFileSync("docs/bayerncollab-page.xml", page);
console.log(`docs/bayerncollab-page.xml: ${FORM_FIELDS.length} fields, ${page.length} characters`);
