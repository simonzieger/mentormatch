# MentorMatch

Matching tool for the TUM CIT mentoring programs – **MINGA** (Informatics), **Buddy** (Mathematics) and **MIX** (Electrical and Computer Engineering).

It reads the registration exports from BayernCollab (Confluence), matches international mentees with student mentors under fixed rules, and prepares every mail – for the main round, for any number of late rounds, and for broadcasts like get-together invitations.

**The app is one HTML file.** Download `MentorMatch.html` from the [latest release](https://github.com/simonzieger/mentormatch/releases/latest) and double-click it – it runs in any browser on Windows or macOS. Nothing to install, no server, and personal data never leaves the browser.

![Matching view](docs/screenshot-matching.png)

## Documentation

- **[User guide](docs/USER-GUIDE.md)** – **start here** if you run the programs: quick start, the semester at a glance, every step with pictures. A short version is inside the app (*Guide* at the top right).
- **[Documentation](docs/DOCUMENTATION.md)** – problem, process, rules, algorithm, memory format, mails, edge cases, development.
- **[Registration page](docs/BAYERNCOLLAB-FORM.md)** – the new BayernCollab page: one form for mentors and mentees.
- **[Form recommendations](docs/FORM-RECOMMENDATIONS.md)** – background: the problems of the old two forms.
- **[Development guide](docs/DEVELOPMENT.md)** – for developers: setup, architecture, rules that must not break, common changes, releases.

## Features

- **Import** of the raw BayernCollab exports (xlsx/csv): column detection, repair of export quirks, filter for the current semester, duplicate handling.
- **Matching with strict rules:** same field first; Math ↔ Informatics only if necessary; ECE only with ECE; a mentor gets a 2nd mentee only if nothing else works; on-time registrations before late ones.
- **Explainable pairs:** every pair shows why it was made. *Review* goes through the pairs with a problem, one after the other. Change, swap, pin or release pairs by hand (with undo) and match the rest again.
- **Rounds with memory:** the result Excel remembers who is matched with whom, since when, who was told what and who withdrew. Late rounds keep existing pairs and send mails only for changes. Every save is a new version.
- **Mails:** personal templates for matches, rejections, withdrawals and broadcasts. Send many at once with the **Outlook package** (drafts in Outlook, check, send all), or one by one.
- **Safety checks** for stale files, a second main round, a wrong semester in the mails, unsaved results, changed email addresses, people registered twice or in both roles.
- **Certificates:** a formal PDF certificate of participation for each mentor, with signature image and logo, locked or digitally signed with a personal certificate, sent as an attachment.
- **Easy to use:** a start screen with four tasks, one next step at a fixed place, light and dark mode, full keyboard use.
- **Demo data** for a main round and a late round, to practice without real people.

| Files | Mails | Broadcast |
|---|---|---|
| ![Files](docs/screenshot-import.png) | ![Mails](docs/screenshot-mails.png) | ![Broadcast](docs/screenshot-broadcast.png) |

## How the matching works

The assignment is a **min-cost max-flow** problem. Mentees send one unit of flow each to compatible mentors; every mentor has one edge per place. The costs are built in tiers so that the rules form a strict order:

1. as many mentees as possible get a mentor,
2. on-time registrations before late ones,
3. fewest 2nd/3rd mentees per mentor,
4. fewest cross-field matches,
5. mentors who wait longer first,
6. best total score (shared hobbies, languages, wishes).

Solved with successive shortest paths (Dijkstra with potentials), the result is a global optimum, not a greedy one. Details in the [documentation](docs/DOCUMENTATION.md#6-algorithm). The engine in `src/engine/` is a dependency-free TypeScript library.

## Development

```bash
npm install
npm run dev        # dev server
npm test           # unit and scenario tests
npm run build      # → dist/MentorMatch.html (the single file to share)
npm run sample     # invented demo exports in sample/
```

Stack: TypeScript, Preact, Vite + `vite-plugin-singlefile`, SheetJS (`xlsx-js-style`), `fflate`. Demo data is invented and uses `example.org` addresses.

## License

MIT
