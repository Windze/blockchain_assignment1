const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Wallet } = require("../src/wallet/wallet");
const { PosBlockchainClient, verifyPosChain } = require("../src/pos/blockchain");
const { calculatePosBlockHash, calculateTxMerkleRoot } = require("../src/pos/block");
const { calculateTxId, buildSignedTx } = require("../src/pos/transaction");
const { sign } = require("../src/crypto/signature");
const { selectValidator } = require("../src/pos/validator");

function makeTempEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pos-test-"));
  return {
    dir,
    chainPath: path.join(dir, "chain.json"),
    walletPath: path.join(dir, "wallet.json"),
    otherWalletPath: path.join(dir, "wallet2.json")
  };
}

test("PoS validator selection is deterministic and respects stake weights", () => {
  const stakes = new Map([
    ["addr1", 50],
    ["addr2", 30],
    ["addr3", 20]
  ]);
  const first = selectValidator("abc", 1, stakes);
  const second = selectValidator("abc", 1, stakes);
  assert.deepEqual(first, second);
  assert.equal(first.totalStake, 100);
});

test("runs demonstration scenario, checks exact coin supply, and refuses missing validator key", () => {
  const env = makeTempEnv();
  try {
    const wallet1 = new Wallet(env.walletPath);
    const wallet2 = new Wallet(env.otherWalletPath);
    const client1 = new PosBlockchainClient(env.chainPath, wallet1, "Victor");
    const client2 = new PosBlockchainClient(env.chainPath, wallet2, "Victor");

    client1.createAccount("Alice");
    client1.createAccount("Bob");
    const b1 = client1.createBlock();
    assert.equal(b1.created, true);

    const balances1 = new Map(client1.getAccountsOverview().map((a) => [a.name, a]));
    assert.equal(balances1.get("Alice").available, 100);
    assert.equal(balances1.get("Bob").available, 100);
    assert.equal(balances1.get("Victor").available, 10);
    assert.equal(balances1.get("Victor").locked, 50);

    const tx = client1.sendCoins("Alice", "Bob", 30, "lunch");
    const foundWaiting = client2.findTransactionById(tx.id);
    assert.equal(foundWaiting.status, "waiting");

    const wrongWalletAttempt = client2.createBlock();
    assert.equal(wrongWalletAttempt.created, false);
    assert.match(wrongWalletAttempt.reason, /Victor/);

    const b2 = client1.createBlock();
    assert.equal(b2.created, true);

    const foundConfirmed = client2.findTransactionById(tx.id);
    assert.equal(foundConfirmed.status, "confirmed");
    assert.equal(foundConfirmed.blockIndex, 2);

    const balances2 = new Map(client2.getAccountsOverview().map((a) => [a.name, a]));
    assert.equal(balances2.get("Alice").available, 70);
    assert.equal(balances2.get("Bob").available, 130);
    assert.equal(balances2.get("Victor").available, 20);
    assert.equal(balances2.get("Victor").locked, 50);

    assert.throws(() => client1.sendCoins("Alice", "Bob", 500, "too much"));

    client1.stakeCoins("Bob", 50, "Bob stake");
    client1.createBlock();
    assert.throws(() => client1.sendCoins("Bob", "Alice", 130, "includes locked"));

    const winners = new Set();
    for (let i = 0; i < 15; i++) {
      const res = client1.createBlock();
      assert.equal(res.created, true);
      winners.add(res.chosen.name);
    }
    assert.equal(winners.has("Victor"), true);
    assert.equal(winners.has("Bob"), true);

    const verifyResult = client2.verify();
    assert.equal(verifyResult.valid, true);
    assert.equal(verifyResult.totalCoins, 50 + 100 * 2 + 10 * 18);
  } finally {
    fs.rmSync(env.dir, { recursive: true, force: true });
  }
});

test("detects changed amount, double spend, forged signature, and wrong validator", () => {
  const env = makeTempEnv();
  try {
    const wallet = new Wallet(env.walletPath);
    const client = new PosBlockchainClient(env.chainPath, wallet, "Victor");

    const { account: alice } = client.createAccount("Alice");
    const { account: bob } = client.createAccount("Bob");
    client.createBlock();

    client.sendCoins("Alice", "Bob", 30, "payment");
    client.createBlock();

    client.stakeCoins("Bob", 50, "stake");
    client.createBlock();

    const base = JSON.parse(fs.readFileSync(env.chainPath, "utf8")).blocks;

    const changedAmount = structuredClone(base);
    changedAmount[2].transactions[0].outputs[0].amount = 300;
    changedAmount[2].transactions[0].id = calculateTxId(changedAmount[2].transactions[0]);
    changedAmount[2].header.merkleRoot = calculateTxMerkleRoot(changedAmount[2].transactions);
    changedAmount[2].hash = calculatePosBlockHash(changedAmount[2].header);
    assert.equal(verifyPosChain(changedAmount).valid, false);
    assert.equal(verifyPosChain(changedAmount).blockIndex, 2);

    const doubleSpend = structuredClone(base);
    const aliceFaucetId = doubleSpend[1].transactions.find((t) => t.type === "faucet" && t.outputs[0].address === alice.address).id;
    const evilTx = buildSignedTx(
      "transfer",
      [{ txId: aliceFaucetId, outputIndex: 0 }],
      [{ address: bob.address, amount: 100, locked: false }],
      "double",
      alice.privateKey
    );
    doubleSpend[3].transactions.unshift(evilTx);
    doubleSpend[3].header.merkleRoot = calculateTxMerkleRoot(doubleSpend[3].transactions);
    doubleSpend[3].hash = calculatePosBlockHash(doubleSpend[3].header);
    const v3 = wallet.findByAddress(doubleSpend[3].header.validator);
    doubleSpend[3].header.signature = sign(doubleSpend[3].hash, v3.privateKey);
    assert.equal(verifyPosChain(doubleSpend).valid, false);
    assert.equal(verifyPosChain(doubleSpend).blockIndex, 3);

    const forged = structuredClone(base);
    forged[2].transactions[0].inputs[0].signature = "abcd";
    forged[2].header.merkleRoot = calculateTxMerkleRoot(forged[2].transactions);
    forged[2].hash = calculatePosBlockHash(forged[2].header);
    const v2 = wallet.findByAddress(forged[2].header.validator);
    forged[2].header.signature = sign(forged[2].hash, v2.privateKey);
    assert.equal(verifyPosChain(forged).valid, false);
    assert.equal(verifyPosChain(forged).blockIndex, 2);

    const wrongVal = structuredClone(base);
    wrongVal[2].header.validator = alice.address;
    wrongVal[2].hash = calculatePosBlockHash(wrongVal[2].header);
    wrongVal[2].header.signature = sign(wrongVal[2].hash, alice.privateKey);
    assert.equal(verifyPosChain(wrongVal).valid, false);
    assert.equal(verifyPosChain(wrongVal).blockIndex, 2);
  } finally {
    fs.rmSync(env.dir, { recursive: true, force: true });
  }
});
