// Writes sample/mentors.xlsx and sample/mentees.xlsx (fake data) for testing.
// Usage: npm run sample
import { mkdirSync, writeFileSync } from "node:fs";
import XLSX from "xlsx-js-style";
import { makeFormSample, makeSample } from "../src/io/sample.ts";

mkdirSync("sample", { recursive: true });
for (const late of [false, true]) {
  const { mentors, mentees } = makeSample({ late });
  for (const [name, rows] of [["Mentor", mentors], ["Mentee", mentees]]) {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), "Export");
    const file = `sample/CIT Mentoring Programs - ${name} Registration (DEMO${late ? ", later in September" : ""}).xlsx`;
    writeFileSync(file, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
  }
  console.log(`sample/${late ? " (late)" : ""}: ${mentors.length - 1} mentor rows, ${mentees.length - 1} mentee rows`);
}

// The new form: one export for both roles, with a semester field.
for (const late of [false, true]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(makeFormSample({ late }), { cellDates: true }), "Export");
  writeFileSync(`sample/CIT Mentoring Programs - Registration form (DEMO${late ? ", later in September" : ""}).xlsx`,
    XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
console.log("sample/: new form export (one file for both roles)");
