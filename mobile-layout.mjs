function viewportSize(root) {
  const visualWidth = Number(root?.visualViewport?.width || 0);
  const visualHeight = Number(root?.visualViewport?.height || 0);
  return {
    width: visualWidth || Number(root?.innerWidth || 0),
    height: visualHeight || Number(root?.innerHeight || 0),
  };
}

export function classifyMobilePortrait(root = globalThis) {
  const { width, height } = viewportSize(root);
  const userAgent = String(root?.navigator?.userAgent || "");
  const platform = String(root?.navigator?.platform || "");
  const windows = /Windows/i.test(userAgent) || /^Win/i.test(platform);
  const touch = Number(root?.navigator?.maxTouchPoints || 0) > 0;
  const coarse = Boolean(root?.matchMedia?.("(pointer: coarse)")?.matches);
  const mobileUa = /iphone|ipad|ipod|android/i.test(userAgent);
  const mobileIdentity = mobileUa
    || root?.navigator?.userAgentData?.mobile === true
    || /^(iPhone|iPad|iPod)$/i.test(platform);

  return !windows
    && mobileIdentity
    && width > 0
    && width <= 600
    && height > width
    && (touch || coarse || mobileUa);
}

export function mobilePortraitCanvasSize() {
  return { width: 640, height: 480 };
}

export function mobileWalletProviderWaitOptions(root = globalThis) {
  return {
    timeoutMs: classifyMobilePortrait(root) ? 12000 : 2000,
    intervalMs: 50,
  };
}

export function shouldOfferBackpackShortcut(root = globalThis, selectionKind = null) {
  const mobileUa = /iphone|ipad|ipod|android/i.test(String(root?.navigator?.userAgent || ""));
  return mobileUa && !selectionKind;
}

export function mobileWalletDownloadOptions(root = globalThis, selectionKind = null) {
  if (selectionKind) return [];
  const userAgent = String(root?.navigator?.userAgent || "");
  const platform = String(root?.navigator?.platform || "");
  const ios = /iphone|ipad|ipod/i.test(userAgent)
    || /^(iPhone|iPad|iPod)$/i.test(platform);
  const android = /android/i.test(userAgent);

  if (ios) {
    return [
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
    ];
  }
  if (android) {
    return [
      {
        id: "backpack-android",
        label: "Backpack · Android",
        href: "https://play.google.com/store/apps/details?id=app.backpack.mobile",
      },
    ];
  }
  return [];
}
