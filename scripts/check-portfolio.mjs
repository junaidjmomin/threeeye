import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const landing = read("vendor-guardian/src/pages/LandingPage.tsx");
for (const claim of ["10,000+", "Banks Trust Us", "Uptime SLA", "SOC 2 compliant", "50+ threat feeds", "14-day trial"]) {
  assert.ok(!landing.includes(claim), `Unsupported landing claim: ${claim}`);
}
assert.ok(landing.includes("Portfolio prototype"), "Missing prototype disclosure");
assert.ok(landing.includes("Illustrative concept artwork"), "Missing artwork disclosure");

const documents = [
  "README.md",
  "vendor-guardian/README.md",
  "docs/architecture.md",
  "docs/sequences.md",
  "docs/local-development.md",
  "docs/provenance.md",
  "docs/verification.md",
  "docs/screenshots/README.md",
];
let links = 0;
for (const document of documents) {
  const content = read(document);
  for (const [, link] of content.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
    if (/^(https?:|mailto:|#)/.test(link)) continue;
    const target = link.split("#")[0];
    assert.ok(existsSync(resolve(root, dirname(document), target)), `${document}: missing ${target}`);
    links++;
  }
}
assert.equal((read("docs/architecture.md").match(/```mermaid/g) || []).length, 1);
assert.equal((read("docs/sequences.md").match(/```mermaid/g) || []).length, 2);
assert.ok(!existsSync(resolve(root, ".gitmodules")), "Stale submodule manifest");
console.log(`PASS: unsupported claims removed; ${documents.length} documents and ${links} local links checked; 3 Mermaid blocks present.`);
console.log("This is a source/documentation audit, not a browser, API, or Mermaid rendering test.");
