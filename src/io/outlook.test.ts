import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { Draft } from "./email";
import { outlookPackage } from "./outlook";

const draft = (i: number): Draft => ({
  id: `d${i}`, kind: "match", to: [`a${i}@example.org`, `b${i}@example.org`], cc: ["program@example.org"], from: "",
  subject: `Match ${i} – Müller`, body: "Dear Anna,\nline 2\n", title: `t${i}`,
});

describe("outlook package", () => {
  const files = unzipSync(outlookPackage([draft(1), draft(2)], "MentorMatch Late round 1 2026-11-24 23-30"));

  it("contains launcher, script, data and readme", () => {
    expect(Object.keys(files).sort()).toEqual(["README.txt", "START - Put mails into Outlook.cmd", "mails.json", "outlook-import.ps1"]);
  });

  it("writes the mails as UTF-8 JSON with Windows line ends", () => {
    const data = JSON.parse(strFromU8(files["mails.json"]));
    expect(data.folder).toBe("MentorMatch Late round 1 2026-11-24 23-30");
    expect(data.mails).toHaveLength(2);
    expect(data.mails[0]).toMatchObject({ to: ["a1@example.org", "b1@example.org"], cc: ["program@example.org"], subject: "Match 1 – Müller" });
    expect(data.mails[0].body).toBe("Dear Anna,\r\nline 2\r\n");
  });

  it("script: BOM for Windows PowerShell 5.1, CRLF, no leftover template syntax", () => {
    expect([...files["outlook-import.ps1"].slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM
    const ps1 = strFromU8(files["outlook-import.ps1"]);
    expect(ps1).not.toMatch(/[^\r]\n/);
    expect(ps1).not.toContain("${");
    expect(ps1).toContain("GetDefaultFolder(16)");
    expect(ps1).toContain("-cne 'SEND'");
    // braces and parentheses are balanced
    const count = (c: string) => ps1.split(c).length - 1;
    expect(count("{")).toBe(count("}"));
    expect(count("(")).toBe(count(")"));
    const cmd = strFromU8(files["START - Put mails into Outlook.cmd"]);
    expect(cmd).toContain('-ExecutionPolicy Bypass -File "%~dp0outlook-import.ps1"');
  });
});
