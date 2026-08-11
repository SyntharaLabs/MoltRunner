import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  classifyMobilePortrait,
  mobilePortraitCanvasSize,
  mobileWalletDownloadOptions,
  shouldOfferBackpackShortcut,
} from "../mobile-layout.mjs";
import * as mobileLayout from "../mobile-layout.mjs";

const gameSource = await readFile(new URL("../game.js", import.meta.url), "utf8");
const stylesSource = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const indexSource = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("classifies a touch wallet WebView from visualViewport geometry", () => {
  const root = {
    innerWidth: 980,
    innerHeight: 720,
    visualViewport: { width: 390, height: 700 },
    navigator: { userAgent: "iPhone", platform: "iPhone", maxTouchPoints: 5 },
    matchMedia: () => ({ matches: true }),
  };

  assert.equal(classifyMobilePortrait(root), true);
});

test("extends provider detection only for positively classified phone wallets", () => {
  assert.equal(typeof mobileLayout.mobileWalletProviderWaitOptions, "function");

  const phone = {
    innerWidth: 980,
    innerHeight: 720,
    visualViewport: { width: 390, height: 700 },
    navigator: { userAgent: "iPhone", platform: "iPhone", maxTouchPoints: 5 },
    matchMedia: () => ({ matches: true }),
  };
  const desktop = {
    innerWidth: 390,
    innerHeight: 844,
    navigator: { userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 0 },
    matchMedia: () => ({ matches: false }),
  };

  assert.deepEqual(mobileLayout.mobileWalletProviderWaitOptions(phone), {
    timeoutMs: 12000,
    intervalMs: 50,
  });
  assert.deepEqual(mobileLayout.mobileWalletProviderWaitOptions(desktop), {
    timeoutMs: 2000,
    intervalMs: 50,
  });
});

test("does not send Windows handhelds or narrow desktop environments into the phone shell", () => {
  const windowsTouch = {
    innerWidth: 390,
    innerHeight: 844,
    navigator: { userAgent: "Windows 11", platform: "Win32", maxTouchPoints: 10 },
    matchMedia: () => ({ matches: true }),
  };
  const desktop = {
    innerWidth: 1440,
    innerHeight: 900,
    navigator: { userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 0 },
    matchMedia: () => ({ matches: false }),
  };
  const linuxTouch = {
    innerWidth: 390,
    innerHeight: 844,
    navigator: { userAgent: "Mozilla/5.0 (X11; Linux x86_64)", platform: "Linux x86_64", maxTouchPoints: 5 },
    matchMedia: () => ({ matches: true }),
  };
  const macCoarse = {
    innerWidth: 390,
    innerHeight: 844,
    navigator: { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", platform: "MacIntel", maxTouchPoints: 0 },
    matchMedia: () => ({ matches: true }),
  };

  assert.equal(classifyMobilePortrait(windowsTouch), false);
  assert.equal(classifyMobilePortrait(desktop), false);
  assert.equal(classifyMobilePortrait(linuxTouch), false);
  assert.equal(classifyMobilePortrait(macCoarse), false);
});

test("uses a stable 4:3 logical mobile viewport with substantially more horizontal world", () => {
  const size = mobilePortraitCanvasSize();
  assert.deepEqual(size, { width: 640, height: 480 });
  assert.equal(size.width / size.height, 4 / 3);
  assert.ok(size.width >= 1.7 * 360);
});

test("offers the Backpack deep link only outside an already-injected wallet browser", () => {
  const iphone = { navigator: { userAgent: "iPhone" } };
  assert.equal(shouldOfferBackpackShortcut(iphone, null), true);
  assert.equal(shouldOfferBackpackShortcut(iphone, "x1"), false);
  assert.equal(shouldOfferBackpackShortcut(iphone, "backpack"), false);
  assert.equal(shouldOfferBackpackShortcut({ navigator: { userAgent: "Macintosh" } }, null), false);
});

test("offers only verified mobile wallet downloads for each phone platform", () => {
  const ios = { navigator: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", platform: "iPhone" } };
  const android = { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9)", platform: "Linux armv8l" } };
  const desktop = { navigator: { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", platform: "MacIntel" } };
  const windowsTouch = { navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0)", platform: "Win32" } };

  assert.deepEqual(mobileWalletDownloadOptions(ios, null), [
    {
      id: "x1-ios",
      label: "X1 Wallet · iOS TestFlight",
      href: "https://testflight.apple.com/join/sxpTfavs",
    },
    {
      id: "backpack-ios",
      label: "Backpack · iOS",
      href: "https://apps.apple.com/us/app/backpack-crypto-wallet/id6445964121",
    },
  ]);
  assert.deepEqual(mobileWalletDownloadOptions(android, null), [
    {
      id: "backpack-android",
      label: "Backpack · Android",
      href: "https://play.google.com/store/apps/details?id=app.backpack.mobile",
    },
  ]);
  assert.deepEqual(mobileWalletDownloadOptions(ios, "x1"), []);
  assert.deepEqual(mobileWalletDownloadOptions(android, "backpack"), []);
  assert.deepEqual(mobileWalletDownloadOptions(desktop, null), []);
  assert.deepEqual(mobileWalletDownloadOptions(windowsTouch, null), []);
});

test("mobile download panel is safe, mobile-only, and never points to Chrome Web Store", () => {
  assert.match(indexSource, /id="mobile-wallet-downloads"[^>]*class="[^"]*hidden[^"]*"/);
  assert.match(gameSource, /mobileWalletDownloadOptions\(window, selectionKind\)/);
  assert.match(gameSource, /function setupBackpackButton\(\)[\s\S]*updateMobileWalletDownloads\(selectionKind\);[\s\S]*shouldOfferBackpackShortcut/);
  assert.match(gameSource, /link\.target = "_blank"/);
  assert.match(gameSource, /link\.rel = "noopener noreferrer"/);
  assert.doesNotMatch(gameSource, /chromewebstore\.google\.com/i);
  assert.doesNotMatch(indexSource, /chromewebstore\.google\.com/i);
  assert.match(stylesSource, /body\.mobile-portrait \.mobile-wallet-downloads\s*\{/);
});

test("game wiring uses the mobile classifier and visualViewport resize signal", () => {
  assert.match(gameSource, /classifyMobilePortrait\(window\)/);
  assert.match(gameSource, /mobilePortraitCanvasSize\(\)/);
  assert.match(gameSource, /visualViewport\?\.addEventListener\("resize", resizeGame\)/);
});

test("non-phone portrait keeps its legacy 9:16 CSS while mobile overrides to 4:3", () => {
  const legacyPortrait = stylesSource.match(/body\.portrait \.canvas-wrap\s*\{[^}]*aspect-ratio:\s*9\s*\/\s*16;[^}]*height:\s*75vh;[^}]*\}/);
  const mobilePortrait = stylesSource.match(/body\.mobile-portrait \.canvas-wrap\s*\{[^}]*height:\s*auto;[^}]*aspect-ratio:\s*4\s*\/\s*3;[^}]*\}/);

  assert.ok(legacyPortrait, "legacy non-phone portrait CSS must remain");
  assert.ok(mobilePortrait, "phone portrait must override with a 4:3 window");
  assert.ok(
    stylesSource.indexOf(mobilePortrait[0]) > stylesSource.indexOf(legacyPortrait[0]),
    "mobile override must appear after the legacy portrait rule",
  );
});

test("optional Jump controls are always null-guarded in test mode", () => {
  assert.doesNotMatch(gameSource, /(?<!if \(ui\.jumpBtn\) )ui\.jumpBtn\.disabled\s*=/);
});

test("phone shell reserves a large Jump control below the gameplay window", () => {
  const canvasPosition = indexSource.indexOf('id="game"');
  const jumpPosition = indexSource.indexOf('id="jump-btn"');
  const statusPosition = indexSource.indexOf('id="status"');

  assert.ok(canvasPosition >= 0, "game canvas must exist");
  assert.ok(jumpPosition > canvasPosition, "Jump control must follow the gameplay window");
  assert.ok(statusPosition > jumpPosition, "status must follow the Jump control");
  assert.match(indexSource, /id="jump-btn"[^>]*class="[^"]*mobile-jump-btn[^"]*"[^>]*>\s*JUMP\s*</);

  assert.match(stylesSource, /\.mobile-jump-btn\s*\{[^}]*display:\s*none;[^}]*\}/);
  assert.match(
    stylesSource,
    /body\.mobile-portrait \.mobile-jump-btn\s*\{[^}]*display:\s*flex;[^}]*width:\s*100%;[^}]*min-height:\s*72px;[^}]*touch-action:\s*manipulation;[^}]*\}/,
  );
});

test("phone shell uses near-edge-to-edge 4:3 gameplay without changing desktop canvas geometry", () => {
  assert.match(stylesSource, /\.canvas-wrap\s*\{[^}]*aspect-ratio:\s*16\s*\/\s*9;[^}]*\}/);
  assert.match(
    stylesSource,
    /body\.mobile-portrait \.canvas-wrap\s*\{[^}]*width:\s*calc\(100vw\s*-\s*4px\);[^}]*aspect-ratio:\s*4\s*\/\s*3;[^}]*\}/,
  );
});

test("phone shell replaces the desktop checklist with compact mobile instructions", () => {
  assert.match(indexSource, /class="mobile-instructions"/);
  assert.match(indexSource, /Tap the big JUMP button/);
  assert.match(indexSource, /0\.1 AGI[^<]*1 X1X/);

  assert.match(stylesSource, /\.mobile-instructions\s*\{[^}]*display:\s*none;[^}]*\}/);
  assert.match(stylesSource, /body\.mobile-portrait \.instructions\s*\{[^}]*display:\s*none;[^}]*\}/);
  assert.match(stylesSource, /body\.mobile-portrait \.mobile-instructions\s*\{[^}]*display:\s*grid;[^}]*\}/);
});

test("phone header wraps optional actions instead of clipping the game brand", () => {
  assert.match(
    stylesSource,
    /body\.mobile-portrait \.topbar-inner\s*\{[^}]*flex-direction:\s*row;[^}]*flex-wrap:\s*wrap;[^}]*\}/,
  );
  assert.match(stylesSource, /body\.mobile-portrait \.backpack-hint\s*\{[^}]*display:\s*none\s*!important;[^}]*\}/);
  assert.match(
    stylesSource,
    /body\.mobile-portrait \.topbar-inner:has\(#backpack-btn:not\(\.hidden\)\) \.actions\s*\{[^}]*width:\s*100%;[^}]*\}/,
  );
});
