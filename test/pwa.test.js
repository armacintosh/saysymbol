import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const PUBLIC_DIR = path.resolve("public");

test("manifest.json has required PWA fields and icons", () => {
  const raw = fs.readFileSync(path.join(PUBLIC_DIR, "manifest.json"), "utf8");
  const manifest = JSON.parse(raw);
  assert.equal(manifest.short_name, "SaySymbol");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes("192x192"));
  assert.ok(sizes.includes("512x512"));
});

test("sw.js precaches core shell assets", () => {
  const sw = fs.readFileSync(path.join(PUBLIC_DIR, "sw.js"), "utf8");
  for (const asset of ["/index.html", "/styles.css", "/app.js", "/vocabulary.js", "/runtime.js"]) {
    assert.ok(sw.includes(asset), `sw.js should cache ${asset}`);
  }
});

test("index.html links manifest, service worker, and legal pages", () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
  assert.match(html, /rel="manifest"\s+href="\/manifest\.json"/);
  assert.match(html, /serviceWorker\.register\(["']\/sw\.js["']\)/);
  assert.match(html, /href="\/privacy\.html"/);
  assert.match(html, /href="\/terms\.html"/);
});
