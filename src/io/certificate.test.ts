import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import {
  certificateCandidates,
  DEFAULT_CERTIFICATE_SETTINGS as S,
  certificateDraft,
  certificatePdf,
  certificateTexts,
  menteesText,
  toWinAnsi,
} from "./certificate";
import { DEFAULT_MAIL_SETTINGS, toEml } from "./email";
import { outlookPackage } from "./outlook";
import type { Recipient } from "./broadcast";

const input = {
  firstName: "Zeynep", lastName: "Yılmaz", field: "mathematics" as const, menteeCount: 2,
  program: "Buddy Program", programEmail: "buddy@example.org", semester: "winter semester 2026/27", date: new Date(2026, 11, 10),
};
// A 1×1 transparent PNG.
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

describe("certificate", () => {
  it("is only for mentors who have a mentee or had one", () => {
    const person = (email: string, more: Partial<Recipient>): Recipient => ({
      email, role: "mentor", firstName: email, lastName: "", field: "informatics", status: "matched", partnerNames: "X", partnerCount: 1, formerNames: "", formerCount: 0, firstRound: 0, ...more,
    });
    const list = [
      person("with", {}),
      person("three", { partnerCount: 3 }),
      person("without", { status: "unmatched", partnerCount: 0, partnerNames: "" }),
      person("left", { status: "withdrawn", partnerCount: 0, partnerNames: "" }),
      person("had one", { status: "unmatched", partnerCount: 0, partnerNames: "", formerNames: "Y", formerCount: 1 }),
      person("left later", { status: "withdrawn", partnerCount: 0, partnerNames: "", formerNames: "Y", formerCount: 1 }),
      person("mentee", { role: "mentee" }),
    ];
    expect(certificateCandidates(list).map((r) => r.email)).toEqual(["with", "three", "had one"]);
  });
  it("fills the generic text", () => {
    const t = certificateTexts(input, S);
    expect(t.title).toBe("Mentor Certificate for Zeynep Yılmaz");
    expect(t.paragraphs).toHaveLength(4);
    expect(t.paragraphs[0]).toContain("in the Buddy Program at the Technical University of Munich");
    expect(t.paragraphs[0]).toContain("subject area of Mathematics during the winter semester 2026/27");
    expect(t.paragraphs[1]).toContain("Buddy Program helps international students");
    expect(t.paragraphs[2]).toContain("supported two international students");
    expect(t.dateLine).toBe("Garching, December 10, 2026");
    expect(t.footer[1]).toContain("buddy@example.org");
    expect(menteesText(1)).toBe("an international student");
    expect(menteesText(5)).toBe("5 international students");
  });

  it("writes only characters the PDF font can show", () => {
    expect(toWinAnsi("Yılmaz Şahin Łukasz Müller café €")).toBe("Yilmaz Sahin Lukasz Müller café €");
    expect(toWinAnsi("王")).toBe("?");
  });

  it("builds a one-page A4 PDF, with and without signature and logo", async () => {
    for (const images of [{}, { signature: PNG, logo: PNG }]) {
      const bytes = await certificatePdf(input, { ...S, signerName: "A. Coordinator", lock: false }, images);
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
      expect(Math.round(doc.getPage(0).getWidth())).toBe(595);
      expect(doc.getTitle()).toBe("Mentor Certificate for Zeynep Yilmaz");
    }
  });

  it("locks the PDF by default: no password to open, but encrypted with permissions", async () => {
    const bytes = await certificatePdf(input, S, { signature: PNG });
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text).toContain("/Encrypt");
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    expect(doc.isEncrypted).toBe(true);
  });

  it("attaches the PDF to the mail, in .eml and in the Outlook package", async () => {
    const r: Recipient = { email: "z@example.org", role: "mentor", firstName: "Zeynep", lastName: "Yılmaz", field: "mathematics", status: "matched", partnerNames: "A, B", partnerCount: 2, formerNames: "", formerCount: 0, firstRound: 0 };
    const pdf = await certificatePdf(input, S);
    const d = certificateDraft(r, DEFAULT_MAIL_SETTINGS, pdf);
    expect(d.attachments?.[0].name).toBe("Mentor certificate - Zeynep Yılmaz.pdf");
    expect(d.subject).toContain("thank you and your certificate");
    const eml = toEml(d);
    expect(eml).toContain("Content-Type: multipart/mixed");
    expect(eml).toContain("Content-Type: application/pdf");
    expect(eml).toContain(btoa(String.fromCharCode(...pdf.subarray(0, 30))).slice(0, 20));

    const zip = unzipSync(outlookPackage([d], "Test"));
    const mails = JSON.parse(strFromU8(zip["mails.json"]));
    const path = mails.mails[0].attachments[0];
    expect(path).toBe("attachments/001/Mentor certificate - Zeynep Yılmaz.pdf");
    expect(zip[path].length).toBe(pdf.length);
    expect(strFromU8(zip["outlook-import.ps1"])).toContain("Attachments.Add");
  });
});

describe("digital signature", () => {
  // A self-signed test certificate (invented person), password "secret123". Never use it for real files.
  const p12 = new Uint8Array(readFileSync(new URL("./fixtures/test-signer.p12", import.meta.url)));

  it("reads the certificate and refuses a wrong password", async () => {
    const { readSignKey } = await import("./sign");
    const info = readSignKey({ p12, passphrase: "secret123" });
    expect(info.name).toBe("Dr. Jane Doe");
    expect(info.validTo.getTime()).toBeGreaterThan(Date.now());
    expect(() => readSignKey({ p12, passphrase: "wrong" })).toThrow();
  });

  it("signs the certificate PDF instead of locking it", async () => {
    const bytes = await certificatePdf(input, { ...S, signerName: "Dr. Jane Doe" }, { signature: PNG }, { p12, passphrase: "secret123" });
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text).toContain("/ByteRange");
    expect(text).toContain("/adbe.pkcs7.detached");
    expect(text).not.toContain("/Encrypt");
  });
});
