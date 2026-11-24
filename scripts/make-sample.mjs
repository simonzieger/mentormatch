// Writes sample/mentors.xlsx and sample/mentees.xlsx (fake data) for testing.
// Usage: npm run sample
import { mkdirSync, writeFileSync } from "node:fs";
import XLSX from "xlsx-js-style";
import { makeSample } from "../src/io/sample.ts";

const { mentors, mentees } = makeSample();
mkdirSync("sample", { recursive: true });
for (const [name, rows] of [["mentors", mentors], ["mentees", mentees]]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), "Export");
  writeFileSync(`sample/CIT Mentoring Programs - ${name === "mentors" ? "Mentor" : "Mentee"} Registration (DEMO).xlsx`,
    XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
console.log(`sample/: ${mentors.length - 1} mentor rows, ${mentees.length - 1} mentee rows`);
