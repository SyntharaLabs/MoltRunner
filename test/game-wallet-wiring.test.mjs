import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const gameSource = await readFile(new URL("../game.js", import.meta.url), "utf8");
const indexSource = await readFile(new URL("../index.html", import.meta.url), "utf8");
const stylesSource = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("game uses the isolated wallet adapter for provider resolution", () => {
  assert.match(gameSource, /from "\.\/wallet-adapter\.mjs(?:\?[^\"]+)?"/);
  assert.match(gameSource, /resolveWalletProvider\(window\)/);
  assert.match(gameSource, /createWalletAdapter\([\s\S]*Transaction/);
});

test("wallet detection waits for delayed mobile injection", () => {
  const detectStart = gameSource.indexOf("async function detectWallet()");
  const detectEnd = gameSource.indexOf("function setupBackpackButton()", detectStart);
  const detectSource = gameSource.slice(detectStart, detectEnd);

  assert.ok(detectStart >= 0 && detectEnd > detectStart);
  assert.match(detectSource, /await waitForWalletProvider\(window/);
  assert.doesNotMatch(detectSource, /setTimeout\(/);
});

test("trusted-session restoration enables both Start and the mobile Jump control", () => {
  const detectStart = gameSource.indexOf("async function detectWallet()");
  const detectEnd = gameSource.indexOf("function setupBackpackButton()", detectStart);
  const detectSource = gameSource.slice(detectStart, detectEnd);

  assert.match(detectSource, /ui\.startBtn\.disabled\s*=\s*false/);
  assert.match(
    detectSource,
    /if\s*\(ui\.jumpBtn\)\s*ui\.jumpBtn\.disabled\s*=\s*false/,
  );
});

test("manual Connect also waits for explicit mobile provider precedence", () => {
  const connectStart = gameSource.indexOf("async function connectWallet()");
  const connectEnd = gameSource.indexOf("ui.connectBtn.addEventListener", connectStart);
  const connectSource = gameSource.slice(connectStart, connectEnd);

  assert.ok(connectStart >= 0 && connectEnd > connectStart);
  assert.match(connectSource, /const selection = await waitForWalletProvider\(window/);
  assert.match(connectSource, /getProvider\(selection\)/);
});

test("startup and manual Connect use the phone-only provider wait policy", () => {
  assert.match(gameSource, /mobileWalletProviderWaitOptions/);

  const detectStart = gameSource.indexOf("async function detectWallet()");
  const detectEnd = gameSource.indexOf("function setupBackpackButton()", detectStart);
  const detectSource = gameSource.slice(detectStart, detectEnd);
  const connectStart = gameSource.indexOf("async function connectWallet()");
  const connectEnd = gameSource.indexOf("ui.connectBtn.addEventListener", connectStart);
  const connectSource = gameSource.slice(connectStart, connectEnd);

  assert.match(
    detectSource,
    /waitForWalletProvider\(window,\s*mobileWalletProviderWaitOptions\(window\)\)/,
  );
  assert.match(
    connectSource,
    /waitForWalletProvider\(window,\s*mobileWalletProviderWaitOptions\(window\)\)/,
  );
});

test("phone wallet lifecycle retries detection without automatic connection", () => {
  const refreshStart = gameSource.indexOf("function refreshMobileWalletDetection()");
  const refreshEnd = gameSource.indexOf("setupBackpackButton();", refreshStart);
  const refreshSource = gameSource.slice(refreshStart, refreshEnd);

  assert.ok(refreshStart >= 0 && refreshEnd > refreshStart);
  assert.match(refreshSource, /classifyMobilePortrait\(window\)/);
  assert.match(refreshSource, /detectWallet\(\)/);
  assert.doesNotMatch(refreshSource, /\.connect\(/);
  assert.match(refreshSource, /addEventListener\("pageshow",\s*refreshMobileWalletDetection\)/);
  assert.match(refreshSource, /addEventListener\("focus",\s*refreshMobileWalletDetection\)/);
  assert.match(refreshSource, /addEventListener\("visibilitychange"/);
  assert.match(refreshSource, /addEventListener\("solana#initialized",\s*refreshMobileWalletDetection\)/);
});

test("overlapping phone lifecycle events share one provider detection attempt", () => {
  const detectStart = gameSource.indexOf("async function detectWallet()");
  const detectEnd = gameSource.indexOf("function setupBackpackButton()", detectStart);
  const detectSource = gameSource.slice(detectStart, detectEnd);

  assert.match(gameSource, /let walletDetectionInFlight\s*=\s*null/);
  assert.match(
    detectSource,
    /if\s*\(walletDetectionInFlight\)\s*return walletDetectionInFlight/,
  );
  assert.match(detectSource, /finally\s*\{/);
  assert.match(detectSource, /walletDetectionInFlight\s*=\s*null/);
});

test("mobile wallet link release loads fresh entry and preserves prior runtime modules", () => {
  const entryVersion = "mobile-wallet-links-2";
  const statsVersion = "global-counters-1";
  const walletVersion = "mobile-wallet-detect-1";
  assert.match(indexSource, new RegExp(`src="game\\.js\\?v=${entryVersion}"`));
  assert.match(indexSource, new RegExp(`href="styles\\.css\\?v=${entryVersion}"`));
  assert.match(gameSource, new RegExp(`from "\\./global-stats\\.mjs\\?v=${statsVersion}"`));
  assert.match(gameSource, new RegExp(`from "\\./wallet-adapter\\.mjs\\?v=${walletVersion}"`));
  assert.match(gameSource, new RegExp(`from "\\./mobile-layout\\.mjs\\?v=${entryVersion}"`));
});

test("confirmed reward claims expose their exact signature on X1Bench", () => {
  const confirmation = gameSource.indexOf('await connection.confirmTransaction(sig, "confirmed")');
  const success = gameSource.indexOf("showClaimSuccessStatus(actualMinted, sig)", confirmation);

  assert.ok(confirmation >= 0, "claim must confirm on chain");
  assert.ok(success > confirmation, "explorer link must be rendered only after confirmation");
  assert.match(gameSource, /function showClaimSuccessStatus\(amount, signature\)/);
  assert.match(gameSource, /https:\/\/x1bench\.vercel\.app\/#\$\{encodeURIComponent\(signature\)\}/);
  assert.match(gameSource, /link\.target\s*=\s*"_blank"/);
  assert.match(gameSource, /link\.rel\s*=\s*"noopener noreferrer"/);
  assert.match(gameSource, /View Transaction on X1Bench/);
  assert.match(stylesSource, /\.tx-link\s*\{/);
});

test("legacy raw provider precedence is removed from game.js", () => {
  assert.doesNotMatch(gameSource, /if \(window\.solana\) return window\.solana/);
  assert.doesNotMatch(gameSource, /if \(window\.x1\) return window\.x1/);
});
