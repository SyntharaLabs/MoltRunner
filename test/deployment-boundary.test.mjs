import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ignore = await readFile(new URL("../.vercelignore", import.meta.url), "utf8");

test("Vercel excludes tests but keeps the new runtime modules deployable", () => {
  const rules = ignore.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  assert.deepEqual(rules, ["/test/"]);
  assert.ok(!rules.some((rule) => rule.includes("wallet-adapter")));
  assert.ok(!rules.some((rule) => rule.includes("mobile-layout")));
  assert.ok(!rules.some((rule) => rule.includes("global-stats")));
});
