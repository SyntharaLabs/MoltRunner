import test from "node:test";
import assert from "node:assert/strict";

import {
  globalAgiBurnsFromSupply,
  resolveGlobalX1xMinted,
  tokenAmountToUiNumber,
} from "../global-stats.mjs";

test("computes global AGI burns from the verified post-launch supply delta", () => {
  const currentSupply = 461_412_159_985_118_007n;
  assert.ok(
    Math.abs(tokenAmountToUiNumber(currentSupply, 9) - 461_412_159.985118007) < 1e-7,
  );
  assert.ok(
    Math.abs(globalAgiBurnsFromSupply(currentSupply, 9) - 38_587_840.014882) < 1e-6,
  );
});

test("uses cumulative program X1X minted and cross-checks current mint supply", () => {
  const result = resolveGlobalX1xMinted({
    programMintedRaw: 17_640_641_000_000_000n,
    mintSupplyRaw: 17_640_641_000_000_000n,
    decimals: 9,
  });

  assert.deepEqual(result, {
    minted: 17_640_641,
    supply: 17_640_641,
    consistent: true,
  });
});

test("retains cumulative minted semantics if supply later differs", () => {
  const result = resolveGlobalX1xMinted({
    programMintedRaw: 17_640_700_000_000_000n,
    mintSupplyRaw: 17_640_641_000_000_000n,
    decimals: 9,
  });

  assert.equal(result.minted, 17_640_700);
  assert.equal(result.supply, 17_640_641);
  assert.equal(result.consistent, false);
});

test("falls back to live X1X supply when program state is temporarily unavailable", () => {
  const result = resolveGlobalX1xMinted({
    programMintedRaw: null,
    mintSupplyRaw: 17_640_641_000_000_000n,
    decimals: 9,
  });

  assert.equal(result.minted, 17_640_641);
  assert.equal(result.consistent, null);
});
