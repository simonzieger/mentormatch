# MentorMatch – Development guide

For developers who maintain or extend MentorMatch. How the app works for users is in the [user guide](USER-GUIDE.md); rules, algorithm and file formats are in the [documentation](DOCUMENTATION.md). This guide covers what you need to change the code safely.

---

## 1. Setup

Requirements: Node.js 22, npm.

```
npm ci              # install exact dependency versions
npm test            # all tests (vitest)
npm run typecheck   # TypeScript
npm run dev         # dev server with hot reload
npm run build       # dist/MentorMatch.html – the single file users get
npm run sample      # regenerate the invented demo exports in sample/
```

Try every change with the demo data: *Try it with demo data* (main round), save the result Excel, then *Late round* → *Practice: demo exports with late registrations* + that Excel.

---

## 2. Architecture

One static HTML file. No server, no network calls, no install. Vite + `vite-plugin-singlefile` inline everything; `scripts/finalize.mjs` copies the build to `dist/MentorMatch.html`.

| Folder | Content | Depends on |
|---|---|---|
| `src/engine/` | matching library: data model, normalization, scoring, min-cost flow | nothing |
| `src/io/` | reading exports, memory (result Excel), mails, Outlook package, broadcast, certificates (PDF), manual changes | engine, SheetJS (`xlsx-js-style`), `fflate`, `pdf-lib`, `@pdfsmaller/pdf-encrypt`, `@signpdf/*`, `node-forge`, `buffer` |
| `src/ui/` | Preact interface, one component per step | engine, io |

- All app state lives in `src/ui/App.tsx`. The step components get data and callbacks as props.
- Logic belongs in `engine/` or `io/` as pure functions with tests. UI components only display and call.
- The only persistent data is the **result Excel** the user saves. `localStorage` holds settings only (list in DOCUMENTATION.md §10).

Data flow of a round:

```
exports ─► importer.toPeople ─► rounds.prepareRound (+ memory) ─► rounds.matchRound ─► engine.match
                                                                        │
            review (App.tsx: pin, change, release, withdraw, undo) ◄────┘
                                │
                rounds.planMails ─► email.buildDrafts ─► outlook / eml / mailto
                rounds.nextState ─► exporter.buildWorkbook ─► result Excel (= memory)
```

---

## 3. Rules that must not break

These are decisions the whole process depends on. Changing one needs a very good reason and new tests.

1. **Result Excels of the running semester must stay readable.** The memory is the sheets *Status* and *Rounds*, read by column name (`rounds.ts`). Once the tool is in use, add new columns only; never rename or remove a column or a status text during a semester. If a text must change, read the old and the new one (`col` and `parseName` in `rounds.ts`). Before the first real semester, the format can still change freely.
2. **A person is identified by role + email (lowercase).** Names can repeat; emails must be unique. Duplicate emails: the newest row counts.
3. **Missing is not withdrawn.** A person who is in the memory but not in the export keeps their pair and gets no mail. Only a withdrawal marked in the app ends a pair.
4. **Mails only for changes.** `planMails` decides who gets a mail, based on what the memory says each person was told. Nobody may get the same news twice.
5. **Rule order is strict.** The matching rules are lexicographic tiers built into integer costs (`match.ts`). A lower rule must never outweigh a higher one. On-time registrations come before late ones.
6. **Pairs from earlier rounds are fixed.** They change only through a withdrawal.
7. **Privacy.** No network requests, no personal data in `localStorage`, no real data in the repository (see §6).
8. **No side is assumed to be larger.** Some semesters have more mentees, some more mentors, and it differs by field. Everything that exists for mentees without a partner exists for mentors too (reasons, mails, Excel sheet, review list), and texts do not say which side was larger.
9. **Test mode is never stored.** It must be off after a reload, so it cannot be left on by mistake.

---

## 4. Common changes

| Change | Where | Also do |
|---|---|---|
| A form column is renamed or added | `io/columns.ts` (aliases) | add the new header to a fixture, test in `io.test.ts` |
| New value for subject area / study program | `engine/normalize.ts` | test in `engine.test.ts` |
| New program or field | `Field` in `engine/types.ts`, `FIELD_NAME` (`io/format.ts`), `FIELD_PROGRAM` (`engine/normalize.ts`), `programs` in `DEFAULT_MAIL_SETTINGS` (`io/email.ts`), field filters in the UI | decide the cross-field rule (`crossFieldPairs`) |
| Default mail text | `DEFAULT_MAIL_SETTINGS` in `io/email.ts` | only templates a user changed are stored, so the new default reaches everybody else; add the old text to `EARLIER_DEFAULT_BODIES`, so browsers that stored it before get the new one too |
| Default weights | `DEFAULT_WEIGHTS` in `engine/types.ts` | same: saved settings in a browser win |
| A new matching rule | hard rule: `engine/scoring.ts`; priority tier: `engine/match.ts` | tests for the order of rules in `engine.test.ts` |
| A new column in the result Excel | `io/exporter.ts` (display) or `rounds.ts` (memory) | rule 1 above |
| A new warning for users | `ui/ImportStep.tsx` (loading) or `ui/ExportStep.tsx` (finishing) | add it to the table in USER-GUIDE.md |

After the planned rework of the BayernCollab forms (see [form recommendations](FORM-RECOMMENDATIONS.md)), some workarounds can go: two columns with the same name (`refineByContent`), hobby and language IDs (`isOpaqueId`), broken encodings (`fixMojibake`). Remove them only together with their tests, and only when old exports are no longer needed.

---

## 5. Tests

- `npm test` must pass before every commit. The tests cover normalization, scoring, the solver, rule order, all round scenarios, the memory format (write and read back), mails, broadcast and the Outlook package.
- New logic gets a test next to its module (`*.test.ts`).
- The UI has no automated tests. Check changes by hand with the demo data, in Chrome or Edge and in Safari.
- The Outlook package (`io/outlook.ts`) can only be tested on Windows with classic Outlook (tested successfully in December 2026). After a change to it, test again with the app's **test mode**, so all mails go to your own address.

---

## 6. Data and privacy in the repository

- Never commit real exports or result Excels. All files in `sample/` and `src/io/fixtures/` are invented; keep it that way. `src/io/fixtures/test-signer.p12` is a self-signed test certificate (password `secret123`) for the signature tests – never use it for real documents, and never commit a real certificate file. `.gitignore` blocks the usual file names in the project root.
- If real data was committed by mistake: removing the file is not enough. The history must be rewritten and GitHub must forget the old commits (delete and recreate the repository, or ask GitHub Support).
- Use the GitHub noreply address for commits (`git config user.email "<id>+<user>@users.noreply.github.com"`).

---

## 7. Releases

1. `npm test` and `npm run build` pass locally.
2. GitHub → *Releases → Draft a new release* → new tag (e.g. `v1.1.0`) on `main` → short notes on what changed → *Publish*.
3. The workflow `.github/workflows/release.yml` runs the tests, builds the app and attaches `MentorMatch.html` and this guide to the release.
4. If nothing is attached after a few minutes: *Actions → Attach MentorMatch.html to release → Run workflow* with the tag.

Versions: patch (`1.0.1`) for fixes, minor (`1.1.0`) for new features, major (`2.0.0`) if result Excels of an earlier version can no longer be read – never during a semester (rule 1).

---

## 8. Open points

- The BayernCollab forms are going to be reworked; adapt the column aliases with 2–3 test registrations from the new forms.
- Possible later: hosting the app on GitHub Pages (it would still run fully in the browser).
