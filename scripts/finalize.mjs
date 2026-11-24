// Copies the single-file build to a friendly name for sharing.
import { copyFileSync, statSync } from "node:fs";
copyFileSync("dist/index.html", "dist/MentorMatch.html");
console.log(`dist/MentorMatch.html (${Math.round(statSync("dist/MentorMatch.html").size / 1024)} KB) – this one file is the app.`);
