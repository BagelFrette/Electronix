// Régénère css/tokens.css depuis outils/tokens.json : node outils/tokens-css.mjs
import { readFileSync, writeFileSync } from "node:fs";
const url = f => new URL(f, import.meta.url);
const t = JSON.parse(readFileSync(url("tokens.json"), "utf8"));
const jour = [], nuit = [];
for (const fam of Object.values(t)) {
  for (const { name, value } of fam?.tokens ?? []) {
    if (typeof value === "string") { jour.push(`--${name}: ${value};`); continue; }
    jour.push(`--${name}: ${value.jour};`);
    if (value.nuit !== value.jour) nuit.push(`--${name}: ${value.nuit};`);
  }
}
const fonts = t.type.fonts.map(f => `@font-face { font-family: "${f.family}"; src: url("../${f.file}") format("woff2"); font-weight: ${f.weight}; font-display: swap; unicode-range: ${f.unicodeRange}; }`);
writeFileSync(url("../css/tokens.css"), `/* Généré depuis outils/tokens.json */
${fonts.join("\n")}
:root {\n  ${jour.join("\n  ")}\n}
[data-night] {\n  ${nuit.join("\n  ")}\n}\n`);
