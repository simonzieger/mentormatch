/**
 * Certificate of participation for mentors, as a PDF (A4, formal letter layout).
 * Built in the browser with pdf-lib; no font files: the standard font Helvetica is used,
 * so characters outside Windows-1252 are written without their accent (e.g. "ı" -> "i").
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { encryptPDF } from "@pdfsmaller/pdf-encrypt";
import { signPdf, type SignKey } from "./sign";
import type { Field } from "../engine/types";
import type { Recipient } from "./broadcast";
import { render, type Draft, type MailSettings } from "./email";
import { FIELD_LABEL } from "../engine/normalize";

export interface CertificateSettings {
  /** Place in front of the date ("Garching, December 10, 2026"). */
  place: string;
  /** Small sender lines at the top. */
  letterhead: string;
  title: string;
  /** Text with placeholders, paragraphs separated by an empty line. */
  body: string;
  /** Short description of each program, used as {{programDescription}}. */
  programText: Record<Field, string>;
  signerName: string;
  /** Function and unit of the signer, one per line. */
  signerTitle: string;
  /** Small lines at the bottom of the page. {{programEmail}} is allowed. */
  footer: string;
  /** Lock the PDF: it opens without a password, can be printed, but not changed. */
  lock: boolean;
}

/** Images the user chose: the signature (PNG) and the logo (PNG or JPG). */
export interface CertificateImages {
  signature?: Uint8Array | null;
  logo?: Uint8Array | null;
}

export const DEFAULT_CERTIFICATE_SETTINGS: CertificateSettings = {
  place: "Garching",
  letterhead: "Technische Universität München | Arcisstraße 21 | 80333 München\nSchool of CIT | Academic and Student Affairs (ASA)",
  title: "Mentor Certificate for {{fullName}}",
  body: `{{fullName}} participated as a mentor in the {{program}} at the Technical University of Munich (TUM), School of Computation, Information and Technology (CIT), in the subject area of {{field}} during the {{semester}}.

{{programDescription}}

As a mentor, {{fullName}} supported {{mentees}} at the start of their stay, for example with administrative matters, questions about the studies and life in Munich.

We thank {{fullName}} for this valuable commitment and the personal support of our international students.`,
  programText: {
    informatics:
      "TUM CIT Informatics warmly welcomes exchange and full-time students from all over the world. The MINGA Mentoring Program helps international students to settle in at TUM and in Munich (“Minga” in Bavarian dialect). TUM students with study experience volunteer as mentors and support international students during their stay.",
    mathematics:
      "TUM CIT Mathematics warmly welcomes exchange and full-time students from all over the world. The Buddy Program helps international students to settle in at TUM and in Munich. TUM students with study experience volunteer as buddies and support international students during their stay.",
    ece:
      "TUM CIT Electrical and Computer Engineering warmly welcomes exchange and full-time students from all over the world. The MIX Mentoring Program helps international students to settle in at TUM and in Munich. TUM students with study experience volunteer as mentors and support international students during their stay.",
  },
  signerName: "",
  signerTitle: "Incoming Exchange Coordinator\nTUM School of Computation, Information and Technology",
  footer:
    "Technical University of Munich | School of Computation, Information and Technology | Academic and Student Affairs (ASA)\nBoltzmannstr. 3 | 85748 Garching b. München | Germany | {{programEmail}}",
  lock: true,
};

export interface CertificateInput {
  firstName: string;
  lastName: string;
  field: Field | null;
  /** Number of mentees the person supported. */
  menteeCount: number;
  program: string;
  programEmail: string;
  semester: string;
  date: Date;
}

const NUMBER_WORD = ["", "an international student", "two international students", "three international students"];
export const menteesText = (n: number) => NUMBER_WORD[n] ?? `${n} international students`;

/** "December 10, 2026" – like the template. */
export const letterDate = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export function certificateValues(c: CertificateInput, s: CertificateSettings): Record<string, string> {
  const field = c.field ?? "informatics";
  const v = {
    firstName: c.firstName,
    lastName: c.lastName,
    fullName: `${c.firstName} ${c.lastName}`.trim(),
    program: c.program,
    programEmail: c.programEmail,
    field: FIELD_LABEL[field],
    semester: c.semester,
    mentees: menteesText(Math.max(1, c.menteeCount)),
    date: letterDate(c.date),
    programDescription: "",
  };
  v.programDescription = render(s.programText[field] ?? "", v);
  return v;
}

/** The texts of one certificate, after the placeholders are filled in. */
export function certificateTexts(c: CertificateInput, s: CertificateSettings) {
  const v = certificateValues(c, s);
  return {
    title: render(s.title, v),
    paragraphs: render(s.body, v)
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
      .filter(Boolean),
    footer: render(s.footer, v).split("\n").filter((l) => l.trim()),
    dateLine: `${s.place ? `${s.place}, ` : ""}${v.date}`,
  };
}

// ---------------------------------------------------------------- characters

/** Characters of Windows-1252 beyond Latin-1, which the standard PDF fonts can write. */
const CP1252_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
const SPECIAL: Record<string, string> = { ı: "i", İ: "I", ł: "l", Ł: "L", đ: "d", Đ: "D", ħ: "h", ŀ: "l", " ": " ", " ": " " };

/** Text that the standard PDF fonts can write: other letters lose their accent ("Şahin" -> "Sahin"). */
export function toWinAnsi(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa1 && code <= 0xff) || CP1252_EXTRA.includes(ch)) out += ch;
    else if (SPECIAL[ch]) out += SPECIAL[ch];
    else if (ch === "\n" || ch === "\t") out += " ";
    else {
      const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      out += /^[\x20-\x7e]$/.test(base) ? base : "?";
    }
  }
  return out;
}

// ---------------------------------------------------------------- layout

const MM = 72 / 25.4;
const A4: [number, number] = [210 * MM, 297 * MM];
const LEFT = 25 * MM;
const RIGHT = 20 * MM;
const WIDTH = A4[0] - LEFT - RIGHT;
const GREY = rgb(0.38, 0.38, 0.38);
const BLACK = rgb(0, 0, 0);

/** Splits text into lines that fit `width`. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[][] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[][] = [];
  let line: string[] = [];
  for (const w of words) {
    const candidate = [...line, w].join(" ");
    if (line.length && font.widthOfTextAtSize(candidate, size) > width) {
      lines.push(line);
      line = [w];
    } else line.push(w);
  }
  if (line.length) lines.push(line);
  return lines;
}

/** A justified paragraph (the last line is left-aligned). Returns the new y. */
function paragraph(page: PDFPage, text: string, font: PDFFont, size: number, x: number, y: number, width: number, leading: number): number {
  const lines = wrap(text, font, size, width);
  lines.forEach((words, i) => {
    const last = i === lines.length - 1 || words.length === 1;
    if (last) {
      page.drawText(words.join(" "), { x, y, size, font, color: BLACK });
    } else {
      const wordsWidth = words.reduce((s, w) => s + font.widthOfTextAtSize(w, size), 0);
      const gap = (width - wordsWidth) / (words.length - 1);
      let cx = x;
      for (const w of words) {
        page.drawText(w, { x: cx, y, size, font, color: BLACK });
        cx += font.widthOfTextAtSize(w, size) + gap;
      }
    }
    y -= leading;
  });
  return y;
}

const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

/**
 * Locks the PDF with the standard PDF permissions: no password to open, printing allowed,
 * changing, commenting and copying not allowed. The owner password is random and not kept:
 * to change a certificate, make a new one in the app.
 */
async function lockPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const random = new Uint8Array(24);
  crypto.getRandomValues(random);
  const ownerPassword = Array.from(random, (b) => b.toString(16).padStart(2, "0")).join("");
  const options = {
    ownerPassword,
    allowPrinting: true,
    allowHighQualityPrint: true,
    allowModifying: false,
    allowCopying: false,
    allowAnnotating: false,
    allowFillingForms: false,
    allowExtraction: true, // screen readers may read the text
    allowAssembly: false,
  };
  try {
    return await encryptPDF(bytes, "", { ...options, algorithm: "AES-256" });
  } catch {
    // AES-256 needs Web Crypto; without it (rare), RC4 gives the same permissions.
    return encryptPDF(bytes, "", { ...options, algorithm: "RC4" });
  }
}

/**
 * One certificate as PDF bytes.
 * Images: the signature as PNG (transparent background looks best) and the logo (PNG or JPG), both optional.
 */
export async function certificatePdf(
  c: CertificateInput,
  s: CertificateSettings,
  images: CertificateImages = {},
  /** Digital signature with a personal certificate. Then the lock is not used: the signature protects the PDF. */
  sign: SignKey | null = null,
): Promise<Uint8Array> {
  const t = certificateTexts(c, s);
  const doc = await PDFDocument.create();
  doc.setTitle(toWinAnsi(t.title));
  doc.setCreator("MentorMatch");
  const page = doc.addPage(A4);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const top = A4[1];

  // Logo, top right
  if (images.logo) {
    const img = isPng(images.logo) ? await doc.embedPng(images.logo) : await doc.embedJpg(images.logo);
    const scale = Math.min(45 * MM / img.width, 16 * MM / img.height);
    page.drawImage(img, { x: A4[0] - RIGHT - img.width * scale, y: top - 14 * MM - img.height * scale, width: img.width * scale, height: img.height * scale });
  }

  // Letterhead
  let y = top - 22 * MM;
  for (const line of s.letterhead.split("\n").filter((l) => l.trim())) {
    page.drawText(toWinAnsi(line), { x: LEFT, y, size: 8, font: regular, color: GREY });
    y -= 11;
  }

  // Addressee and date
  y = top - 62 * MM;
  page.drawText("To whom it may concern", { x: LEFT, y, size: 11, font: regular, color: BLACK });
  const date = toWinAnsi(t.dateLine);
  page.drawText(date, { x: A4[0] - RIGHT - regular.widthOfTextAtSize(date, 11), y, size: 11, font: regular, color: BLACK });

  // Title
  y -= 20 * MM;
  for (const line of wrap(toWinAnsi(t.title), bold, 15, WIDTH)) {
    page.drawText(line.join(" "), { x: LEFT, y, size: 15, font: bold, color: BLACK });
    y -= 20;
  }

  // Text
  y -= 10;
  for (const p of t.paragraphs) {
    y = paragraph(page, toWinAnsi(p), regular, 11, LEFT, y, WIDTH, 16) - 9;
  }

  // Signature
  y -= 12 * MM;
  if (images.signature) {
    const img = isPng(images.signature) ? await doc.embedPng(images.signature) : await doc.embedJpg(images.signature);
    const scale = Math.min(60 * MM / img.width, 20 * MM / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    page.drawImage(img, { x: LEFT, y: y - 2, width: w, height: h });
  }
  y -= 4;
  page.drawLine({ start: { x: LEFT, y }, end: { x: LEFT + 70 * MM, y }, thickness: 0.5, color: GREY });
  y -= 14;
  if (s.signerName.trim()) {
    page.drawText(toWinAnsi(s.signerName.trim()), { x: LEFT, y, size: 11, font: bold, color: BLACK });
    y -= 14;
  }
  for (const line of s.signerTitle.split("\n").filter((l) => l.trim())) {
    page.drawText(toWinAnsi(line), { x: LEFT, y, size: 10, font: regular, color: BLACK });
    y -= 13;
  }

  // Footer
  let fy = 14 * MM + (t.footer.length - 1) * 10;
  page.drawLine({ start: { x: LEFT, y: fy + 14 }, end: { x: A4[0] - RIGHT, y: fy + 14 }, thickness: 0.4, color: GREY });
  for (const line of t.footer) {
    page.drawText(toWinAnsi(line), { x: LEFT, y: fy, size: 7.5, font: regular, color: GREY });
    fy -= 10;
  }
  if (sign) {
    return signPdf(doc, sign, {
      name: s.signerName.trim() || "MentorMatch",
      reason: `Certificate of participation – ${c.program}`,
      location: s.place,
      contact: c.programEmail,
    });
  }
  const bytes = await doc.save();
  return s.lock ? lockPdf(bytes) : bytes;
}

/** File name of a certificate: "Mentor certificate - Anna Meyer.pdf". */
export const certificateFileName = (firstName: string, lastName: string) =>
  `Mentor certificate - ${`${firstName} ${lastName}`.trim().replace(/[\\/:*?"<>|]+/g, "")}.pdf`;

// ---------------------------------------------------------------- mails


/** Only mentors who have a mentee, or had one who left the program, get a certificate and the thank-you mail. */
export const certificateCandidates = (recipients: Recipient[]) =>
  recipients.filter((r) => r.role === "mentor" && r.status !== "withdrawn" && r.partnerCount + r.formerCount > 0);

export function certificateInput(r: Recipient, mail: MailSettings, date: Date): CertificateInput {
  const program = mail.programs[r.field ?? "informatics"];
  return {
    firstName: r.firstName, lastName: r.lastName, field: r.field, menteeCount: r.partnerCount || r.formerCount,
    program: program.name, programEmail: program.email, semester: mail.semester, date,
  };
}

/** The mail with the certificate attached. No CC: the program mailbox does not need every copy. */
export function certificateDraft(r: Recipient, mail: MailSettings, pdf: Uint8Array): Draft {
  const t = mail.templates.certificate;
  const program = mail.programs[r.field ?? "informatics"];
  const v = { firstName: r.firstName, lastName: r.lastName, program: program.name, programEmail: program.email, semester: mail.semester, signature: mail.signature };
  return {
    id: `certificate:${r.email}`,
    kind: "certificate",
    to: [r.email],
    cc: [],
    from: mail.setFrom ? program.email : "",
    subject: render(t.subject, v),
    body: render(t.body, v),
    title: `${r.firstName} ${r.lastName}`.trim(),
    attachments: [{ name: certificateFileName(r.firstName, r.lastName), data: pdf }],
  };
}
