/**
 * "Outlook package" for Windows: puts many mails into classic Outlook at once.
 *
 * ZIP content:
 *   START - Put mails into Outlook.cmd   (double-click; starts the PowerShell script)
 *   outlook-import.ps1                   (creates drafts via Outlook's COM interface)
 *   mails.json                           (the mails)
 *   README.txt
 *
 * Flow: drafts are created in a new folder "Drafts > MentorMatch …". The user checks,
 * edits or deletes them in Outlook. Then the script asks once and sends all drafts
 * that are still in that folder. Classic Outlook cannot send many drafts at once
 * by itself, so the script does this last step.
 */
import { strToU8, zipSync } from "fflate";
import type { Draft } from "./email";

const PS1 = String.raw`# MentorMatch - Outlook import
# Creates every mail of mails.json as a draft in a new Outlook folder (under Drafts).
# You check the drafts in Outlook. Then this window asks whether to send them all.
# Needs classic Outlook for Windows (not "new Outlook", not Outlook for Mac).

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$jsonPath = Join-Path $here 'mails.json'

function Stop-WithMessage($text) {
  Write-Host ''
  Write-Host $text -ForegroundColor Red
  Read-Host 'Press Enter to close'
  exit 1
}

if (-not (Test-Path $jsonPath)) { Stop-WithMessage 'mails.json not found. Unzip the whole package into one folder first.' }
$data = [System.IO.File]::ReadAllText($jsonPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$total = @($data.mails).Count

try { $outlook = New-Object -ComObject Outlook.Application }
catch { Stop-WithMessage 'Classic Outlook was not found. This does not work with "new Outlook". Use the .eml drafts or the Word mail merge instead.' }

$namespace = $outlook.GetNamespace('MAPI')
$drafts = $namespace.GetDefaultFolder(16)   # 16 = Drafts
$folder = $null
foreach ($f in $drafts.Folders) { if ($f.Name -eq $data.folder) { $folder = $f } }
if ($folder -ne $null -and $folder.Items.Count -gt 0) {
  Stop-WithMessage ("The folder 'Drafts > " + $data.folder + "' already has " + $folder.Items.Count + " mails. Did you run this package before? Send or delete those drafts first.")
}
if ($folder -eq $null) { $folder = $drafts.Folders.Add($data.folder) }

Write-Host ("Creating " + $total + " drafts in 'Drafts > " + $data.folder + "' ...")
$n = 0
foreach ($m in @($data.mails)) {
  $item = $folder.Items.Add(0)   # 0 = mail item
  $item.To = (@($m.to) -join '; ')
  if (@($m.cc).Count -gt 0) { $item.CC = (@($m.cc) -join '; ') }
  if ($m.from) { $item.SentOnBehalfOfName = $m.from }
  $item.Subject = $m.subject
  $item.Body = $m.body
  foreach ($a in @($m.attachments)) { if ($a) { [void]$item.Attachments.Add((Join-Path $here $a)) } }
  $item.Save()
  $n++
  Write-Progress -Activity 'Creating drafts' -Status ("" + $n + " of " + $total) -PercentComplete (100 * $n / [Math]::Max(1, $total))
}
Write-Progress -Activity 'Creating drafts' -Completed
Write-Host ("" + $n + " drafts created.") -ForegroundColor Green
try { $folder.Display() } catch { }

Write-Host ''
Write-Host ("Now check the drafts in Outlook: folder Drafts > " + $data.folder)
Write-Host 'You can change or delete single drafts. Deleted drafts are not sent.'
Write-Host ''
$answer = Read-Host 'Type SEND and press Enter to send all drafts in this folder (anything else = keep them as drafts)'
if ($answer -cne 'SEND') {
  Write-Host 'Nothing was sent. The drafts stay in Outlook. You can send them one by one, or run this file again later.'
  Read-Host 'Press Enter to close'
  exit 0
}

$items = @()
foreach ($it in $folder.Items) { $items += $it }
$sent = 0
foreach ($it in $items) {
  try { $it.Send(); $sent++ }
  catch { Write-Host ("Not sent: " + $it.Subject + " - " + $_.Exception.Message) -ForegroundColor Yellow }
}
Write-Host ("" + $sent + " mails handed to Outlook. Outlook sends them from the Outbox.") -ForegroundColor Green
Read-Host 'Press Enter to close'
`;

/** Second run of the same package: the folder exists. Then only the send step is useful. */
const CMD = [
  "@echo off",
  "title MentorMatch - Outlook import",
  'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0outlook-import.ps1"',
  "if errorlevel 1 pause",
  "",
].join("\r\n");

const README = (count: number, folder: string) =>
  [
    "MentorMatch - Outlook package",
    "",
    `This package puts ${count} mails into classic Outlook for Windows.`,
    "",
    "1. Unzip the whole package into one folder (right-click > Extract all).",
    "2. Make sure classic Outlook is open.",
    '3. Double-click "START - Put mails into Outlook.cmd".',
    "   If Windows shows \"Windows protected your PC\": More info > Run anyway.",
    "   If Outlook asks whether a program may access it or send mails: allow it.",
    `4. All mails appear as drafts in: Drafts > ${folder}`,
    "5. Check them in Outlook. Change or delete single drafts if needed.",
    '6. Back in the black window: type SEND and press Enter. All drafts in that folder are sent.',
    "   Anything else keeps them as drafts.",
    "",
    "Does not work with \"new Outlook\" or on a Mac: use the .eml drafts or the Word mail merge in MentorMatch.",
    "",
  ].join("\r\n");

export function outlookPackage(drafts: Draft[], folder: string): Uint8Array {
  // Attachments (e.g. certificates) go into the ZIP; mails.json names them by their path.
  const files: Record<string, Uint8Array> = {};
  const data = {
    folder,
    mails: drafts.map((d, i) => {
      const attachments = (d.attachments ?? []).map((a) => {
        const path = `attachments/${String(i + 1).padStart(3, "0")}/${a.name}`;
        files[path] = a.data;
        return path;
      });
      return {
        to: d.to,
        cc: d.cc,
        from: d.from,
        subject: d.subject,
        body: d.body.replace(/\r?\n/g, "\r\n"),
        ...(attachments.length ? { attachments } : {}),
      };
    }),
  };
  const bom = "﻿";
  return zipSync(
    {
      "START - Put mails into Outlook.cmd": strToU8(CMD),
      "outlook-import.ps1": strToU8(bom + PS1.replace(/\r?\n/g, "\r\n")),
      "mails.json": strToU8(JSON.stringify(data, null, 1)),
      "README.txt": strToU8(README(drafts.length, folder)),
      ...files,
    },
    { level: 6 },
  );
}
