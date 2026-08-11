import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

import {
  createWalletAdapter,
  resolveWalletProvider,
  waitForWalletProvider,
} from "../wallet-adapter.mjs";

test("prefers the explicit X1 Wallet mobile namespace over generic solana", () => {
  const x1Wallet = { name: "x1-mobile", connect() {} };
  const genericSolana = { name: "generic", connect() {} };

  assert.deepEqual(
    resolveWalletProvider({ x1Wallet, solana: genericSolana }),
    { kind: "x1", provider: x1Wallet },
  );
});

test("recognizes all evidenced X1 Wallet mobile namespaces", () => {
  const providers = [
    ["x1Wallet", { name: "camel", connect() {} }],
    ["x1wallet", { name: "lower", connect() {} }],
    ["x1", { name: "legacy", connect() {} }],
  ];

  for (const [key, provider] of providers) {
    assert.deepEqual(resolveWalletProvider({ [key]: provider }), {
      kind: "x1",
      provider,
    });
  }

  const flagged = { isX1Wallet: true, connect() {} };
  assert.deepEqual(resolveWalletProvider({ solana: flagged }), {
    kind: "x1",
    provider: flagged,
  });
});

test("preserves Backpack-specific providers before generic solana", () => {
  const backpack = { solana: { name: "backpack-solana", connect() {} } };
  const genericSolana = { name: "generic", connect() {} };

  assert.deepEqual(resolveWalletProvider({ backpack, solana: genericSolana }), {
    kind: "backpack",
    provider: backpack.solana,
  });
});

test("keeps the legacy generic solana fallback for existing desktop behavior", () => {
  const solana = { name: "legacy-extension", connect() {} };
  assert.deepEqual(resolveWalletProvider({ solana }), {
    kind: "legacy",
    provider: solana,
  });
});

test("returns null when no supported provider is injected", () => {
  assert.equal(resolveWalletProvider({}), null);
});

test("ignores an incapable X1 namespace placeholder in favor of a functional provider", () => {
  const placeholder = { name: "not-ready" };
  const solana = { connect() {} };
  assert.deepEqual(resolveWalletProvider({ x1Wallet: placeholder, solana }), {
    kind: "legacy",
    provider: solana,
  });
});

test("X1 Wallet connect requests X1 Mainnet and retains the returned account", async () => {
  const account = { toString: () => "X1Account111111111111111111111111111111111" };
  const calls = [];
  const native = {
    publicKey: null,
    async connect(options) {
      calls.push(options);
      return { publicKey: account };
    },
  };
  const wallet = createWalletAdapter({ kind: "x1", provider: native });

  const result = await wallet.connect();

  assert.deepEqual(calls, [{ chain: "x1:mainnet" }]);
  assert.equal(result.publicKey, account);
  assert.equal(wallet.publicKey, account);
});

test("Backpack connect and signing remain native and argument-compatible", async () => {
  const account = { toString: () => "Backpack11111111111111111111111111111111" };
  const transaction = { id: "original-transaction" };
  const calls = [];
  const signed = { id: "native-signed" };
  const native = {
    publicKey: account,
    async connect(...args) {
      calls.push(["connect", args]);
      return { publicKey: account };
    },
    async signTransaction(value) {
      calls.push(["sign", value]);
      return signed;
    },
  };
  const wallet = createWalletAdapter({ kind: "backpack", provider: native });

  await wallet.connect();
  const result = await wallet.signTransaction(transaction);

  assert.deepEqual(calls[0], ["connect", []]);
  assert.equal(calls[1][1], transaction);
  assert.equal(result, signed);
});

test("request-only X1 Wallet receives an explicit connect request", async () => {
  const account = { toString: () => "RequestOnly111111111111111111111111111111" };
  const calls = [];
  const native = {
    async request(payload) {
      calls.push(payload);
      return { address: account };
    },
  };
  const wallet = createWalletAdapter({ kind: "x1", provider: native });

  const result = await wallet.connect();

  assert.deepEqual(calls, [{ method: "connect", params: { chain: "x1:mainnet" } }]);
  assert.equal(result.publicKey, account);
  assert.equal(wallet.publicKey, account);
});

test("X1 Wallet signs isolated transaction bytes and returns an app transaction", async () => {
  const nativeCalls = [];
  const native = {
    publicKey: { toString: () => "X1Signer111111111111111111111111111111111" },
    async signTransaction(payload) {
      nativeCalls.push(payload);
      return Uint8Array.from([9, 8, 7]);
    },
  };
  const originalSignatures = [{ publicKey: "payer", signature: null }];
  const transaction = {
    signatures: originalSignatures,
    instructions: [{ id: "ix" }],
    serialize(options) {
      assert.deepEqual(options, {
        requireAllSignatures: false,
        verifySignatures: false,
      });
      this.signatures.push({ publicKey: "temporary", signature: null });
      return Uint8Array.from([1, 2, 3]);
    },
    serializeMessage: () => Uint8Array.from([4, 5, 6]),
  };
  class FakeTransaction {
    static from(bytes) {
      return {
        appRealm: true,
        bytes: Array.from(bytes),
        signatures: [{
          publicKey: "X1Signer111111111111111111111111111111111",
          signature: Uint8Array.from([1]),
        }],
        serializeMessage: () => Uint8Array.from([4, 5, 6]),
      };
    }
  }
  const wallet = createWalletAdapter(
    { kind: "x1", provider: native },
    { Transaction: FakeTransaction },
  );

  const signed = await wallet.signTransaction(transaction);

  assert.ok(nativeCalls[0] instanceof Uint8Array);
  assert.deepEqual(Array.from(nativeCalls[0]), [1, 2, 3]);
  assert.equal(signed.appRealm, true);
  assert.deepEqual(signed.bytes, [9, 8, 7]);
  assert.equal(transaction.signatures, originalSignatures);
  assert.equal(transaction.signatures.length, 1);
  assert.equal(transaction.instructions.length, 1);
});

test("X1 Wallet accepts the evidenced signedTransaction byte envelope", async () => {
  const native = {
    publicKey: { toString: () => "X1Signer111111111111111111111111111111111" },
    async signTransaction() {
      return { signedTransaction: Uint8Array.from([6, 5, 4]) };
    },
  };
  class FakeTransaction {
    static from(bytes) {
      return {
        bytes: Array.from(bytes),
        signatures: [{
          publicKey: "X1Signer111111111111111111111111111111111",
          signature: Uint8Array.from([1]),
        }],
        serializeMessage: () => Uint8Array.from([2]),
      };
    }
  }
  const transaction = {
    signatures: [],
    instructions: [],
    serialize: () => Uint8Array.from([1]),
    serializeMessage: () => Uint8Array.from([2]),
  };
  const wallet = createWalletAdapter(
    { kind: "x1", provider: native },
    { Transaction: FakeTransaction },
  );

  assert.deepEqual((await wallet.signTransaction(transaction)).bytes, [6, 5, 4]);
});

test("X1 Wallet rejects signed bytes that substitute a different transaction message", async () => {
  const native = {
    publicKey: { toString: () => "X1Signer111111111111111111111111111111111" },
    async signTransaction() {
      return Uint8Array.from([9, 9, 9]);
    },
  };
  class FakeTransaction {
    static from() {
      return { serializeMessage: () => Uint8Array.from([4, 5, 6]) };
    }
  }
  const wallet = createWalletAdapter(
    { kind: "x1", provider: native },
    { Transaction: FakeTransaction },
  );

  await assert.rejects(
    wallet.signTransaction({
      signatures: [],
      instructions: [],
      serialize: () => Uint8Array.from([1, 2, 3]),
      serializeMessage: () => Uint8Array.from([1, 2, 3]),
    }),
    /X1 Wallet changed the transaction message/,
  );
});

test("X1 Wallet rejects a returned transaction without the connected account signature", async () => {
  const account = { toString: () => "X1Signer111111111111111111111111111111111" };
  const native = {
    publicKey: account,
    async signTransaction() {
      return Uint8Array.from([9, 9, 9]);
    },
  };
  class FakeTransaction {
    static from() {
      return {
        signatures: [],
        serializeMessage: () => Uint8Array.from([1, 2, 3]),
      };
    }
  }
  const wallet = createWalletAdapter(
    { kind: "x1", provider: native },
    { Transaction: FakeTransaction },
  );

  await assert.rejects(
    wallet.signTransaction({
      signatures: [],
      instructions: [],
      serialize: () => Uint8Array.from([1, 2, 3]),
      serializeMessage: () => Uint8Array.from([1, 2, 3]),
    }),
    /X1 Wallet did not sign for the connected account/,
  );
});

test("X1 Wallet accepts signed bytes returned as a foreign-realm ArrayBuffer", async () => {
  const foreignBuffer = vm.runInNewContext("new Uint8Array([7, 4, 1]).buffer");
  const native = {
    publicKey: { toString: () => "X1Foreign11111111111111111111111111111111" },
    async signTransaction() {
      return foreignBuffer;
    },
  };
  class FakeTransaction {
    static from(bytes) {
      return {
        bytes: Array.from(bytes),
        signatures: [{
          publicKey: "X1Foreign11111111111111111111111111111111",
          signature: Uint8Array.from([1]),
        }],
        serializeMessage: () => Uint8Array.from([3]),
      };
    }
  }
  const wallet = createWalletAdapter(
    { kind: "x1", provider: native },
    { Transaction: FakeTransaction },
  );

  const signed = await wallet.signTransaction({
    signatures: [],
    instructions: [],
    serialize: () => Uint8Array.from([1]),
    serializeMessage: () => Uint8Array.from([3]),
  });

  assert.deepEqual(signed.bytes, [7, 4, 1]);
});

test("X1 Wallet reads signed typed-array slices through intrinsic metadata", async () => {
  const returned = Uint8Array.from([7, 8, 9]);
  Object.defineProperties(returned, {
    buffer: { value: Uint8Array.from([1]).buffer },
    byteOffset: { value: 0 },
    byteLength: { value: 1 },
  });
  const native = {
    publicKey: { toString: () => "X1Intrinsic111111111111111111111111111111" },
    async signTransaction() {
      return returned;
    },
  };
  class FakeTransaction {
    static from(bytes) {
      return {
        bytes: Array.from(bytes),
        signatures: [{
          publicKey: "X1Intrinsic111111111111111111111111111111",
          signature: Uint8Array.from([1]),
        }],
        serializeMessage: () => Uint8Array.from([3]),
      };
    }
  }
  const wallet = createWalletAdapter(
    { kind: "x1", provider: native },
    { Transaction: FakeTransaction },
  );

  const signed = await wallet.signTransaction({
    signatures: [],
    instructions: [],
    serialize: () => Uint8Array.from([1]),
    serializeMessage: () => Uint8Array.from([3]),
  });

  assert.deepEqual(signed.bytes, [7, 8, 9]);
});

test("X1 Wallet rejects mutable SharedArrayBuffer-backed signed bytes", {
  skip: typeof SharedArrayBuffer !== "function",
}, async () => {
  const shared = new SharedArrayBuffer(3);
  new Uint8Array(shared).set([7, 8, 9]);
  const native = {
    publicKey: { toString: () => "X1Shared111111111111111111111111111111111" },
    async signTransaction() {
      return new Uint8Array(shared);
    },
  };
  class FakeTransaction {
    static from(bytes) {
      return {
        bytes: Array.from(bytes),
        serializeMessage: () => Uint8Array.from([3]),
      };
    }
  }
  const wallet = createWalletAdapter(
    { kind: "x1", provider: native },
    { Transaction: FakeTransaction },
  );

  await assert.rejects(
    wallet.signTransaction({
      signatures: [],
      instructions: [],
      serialize: () => Uint8Array.from([1]),
      serializeMessage: () => Uint8Array.from([3]),
    }),
    /X1 Wallet returned a malformed signed transaction/,
  );
});

test("fails closed when the injected wallet account changes after connection", async () => {
  const accountA = { toString: () => "AccountA111111111111111111111111111111111" };
  const accountB = { toString: () => "AccountB111111111111111111111111111111111" };
  const native = {
    publicKey: accountA,
    async connect() {
      return { publicKey: accountA };
    },
    async signTransaction(transaction) {
      return transaction;
    },
  };
  const wallet = createWalletAdapter({ kind: "backpack", provider: native });
  await wallet.connect();
  native.publicKey = accountB;

  assert.throws(
    () => wallet.assertCurrentAccount(),
    /Wallet account changed during the active session/,
  );
});

test("fails closed before signing when an observable account disappears", async () => {
  const account = { toString: () => "AccountA111111111111111111111111111111111" };
  let signCalls = 0;
  const native = {
    publicKey: account,
    async connect() {
      return { publicKey: account };
    },
    async signTransaction(transaction) {
      signCalls += 1;
      return transaction;
    },
  };
  const wallet = createWalletAdapter({ kind: "backpack", provider: native });
  await wallet.connect();
  native.publicKey = null;

  assert.throws(
    () => {
      wallet.assertCurrentAccount();
      wallet.signTransaction({});
    },
    /Wallet account became unavailable during the active session/,
  );
  assert.equal(signCalls, 0);
});

test("waits for delayed X1 Wallet injection without connecting automatically", async () => {
  const root = {};
  let connectCalls = 0;
  const provider = {
    async connect() {
      connectCalls += 1;
      return { publicKey: "not-used" };
    },
  };
  setTimeout(() => { root.x1Wallet = provider; }, 5);

  const selection = await waitForWalletProvider(root, {
    timeoutMs: 100,
    intervalMs: 2,
  });

  assert.deepEqual(selection, { kind: "x1", provider });
  assert.equal(connectCalls, 0);
});

test("delayed explicit X1 injection outranks an earlier generic solana provider", async () => {
  const legacy = { connect() {} };
  const x1 = { connect() {} };
  const root = { solana: legacy };
  let connectCalls = 0;
  legacy.connect = () => { connectCalls += 1; };
  x1.connect = () => { connectCalls += 1; };
  setTimeout(() => { root.x1Wallet = x1; }, 5);

  const selection = await waitForWalletProvider(root, {
    timeoutMs: 100,
    intervalMs: 2,
  });

  assert.deepEqual(selection, { kind: "x1", provider: x1 });
  assert.equal(connectCalls, 0);
});

test("delayed provider wait returns null at its bounded timeout", async () => {
  assert.equal(
    await waitForWalletProvider({}, { timeoutMs: 5, intervalMs: 1 }),
    null,
  );
});
