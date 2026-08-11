import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const gameSource = await readFile(new URL("../game.js", import.meta.url), "utf8");
const indexSource = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("global stats UI shows exactly the two requested semantic counters", () => {
  assert.match(indexSource, />Global AGI Burns</);
  assert.match(indexSource, /id="global-agi-burns"/);
  assert.match(indexSource, />Global X1X Minted</);
  assert.match(indexSource, /id="global-x1x-minted"/);
  assert.doesNotMatch(indexSource, />Total Burned</);
  assert.doesNotMatch(indexSource, />Total Minted</);
  assert.doesNotMatch(indexSource, />X1X Supply</);
  assert.doesNotMatch(indexSource, /id="x1x-supply"/);
});

test("public global stats refresh is independent of wallet connection", () => {
  const start = gameSource.indexOf("async function refreshGlobalStats()");
  const end = gameSource.indexOf("function startGlobalStatsRefresh()", start);
  const source = gameSource.slice(start, end);

  assert.ok(start >= 0 && end > start);
  assert.match(gameSource, /from "\.\/global-stats\.mjs\?v=global-counters-1"/);
  assert.match(source, /Promise\.allSettled\(/);
  assert.match(source, /deriveGlobalStatePda\(\)/);
  assert.doesNotMatch(source, /!wallet|wallet\.publicKey/);
  assert.doesNotMatch(source, /!statePda/);
  assert.match(source, /globalAgiBurnsFromSupply/);
  assert.match(source, /resolveGlobalX1xMinted/);
});

test("global counters refresh immediately and while visible without overlapping", () => {
  assert.match(gameSource, /const GLOBAL_STATS_REFRESH_MS\s*=\s*5 \* 60 \* 1000/);
  assert.match(gameSource, /let globalStatsRefreshInFlight\s*=\s*null/);
  assert.match(gameSource, /if \(globalStatsRefreshInFlight\) return globalStatsRefreshInFlight/);
  assert.match(gameSource, /function startGlobalStatsRefresh\(\)/);
  assert.match(gameSource, /void refreshGlobalStats\(\)/);
  assert.match(gameSource, /setInterval\([\s\S]*document\.hidden[\s\S]*GLOBAL_STATS_REFRESH_MS/);
  assert.match(gameSource, /addEventListener\("focus",\s*refreshVisibleGlobalStats\)/);
  assert.match(gameSource, /addEventListener\("visibilitychange"/);
  assert.match(gameSource, /startGlobalStatsRefresh\(\)/);
});
