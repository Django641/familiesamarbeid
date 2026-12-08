// Kopierer pdf.js sine hjelpefiler (wasm-dekodere for skannede PDF-er og standardfonter)
// til public/pdfjs/, så dokumentvisningen kan hente dem. Kjøres av npm etter installasjon
// (postinstall), også i Vercel-builden, så de alltid matcher installert pdfjs-dist.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "node_modules/pdfjs-dist");
const dest = path.join(root, "public/pdfjs");

if (!fs.existsSync(src)) {
  console.warn("copy-pdfjs: fant ikke pdfjs-dist, hopper over");
  process.exit(0);
}
fs.rmSync(dest, { recursive: true, force: true });
for (const dir of ["wasm", "standard_fonts"]) {
  fs.cpSync(path.join(src, dir), path.join(dest, dir), { recursive: true });
}
console.log("copy-pdfjs: kopierte wasm og standard_fonts til public/pdfjs");
