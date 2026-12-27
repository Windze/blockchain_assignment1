const test = require("node:test");
const assert = require("node:assert/strict");
const { generateKeys, publicKeyToAddress } = require("../src/crypto/rsa");
const { applyTransactionToUtxo, getBalance } = require("../src/pos/utxo");
const {
  calculateTxId,
  buildSignedTx,
  createGenesisTx,
  createFaucetTx,
  createTransferTx,
  createStakeTx,
  createUnstakeTx,
  validateTransaction
} = require("../src/pos/transaction");

function makeAccount(name) {
  const { publicKey, privateKey } = generateKeys();
  return {
    name,
    address: publicKeyToAddress(publicKey),
    publicKey,
    privateKey
  };
}

test("handles UTXO transfer with change and enforces all 8 rejection rules", () => {
  const victor = makeAccount("Victor");
  const alice = makeAccount("Alice");
  const bob = makeAccount("Bob");

  const utxoSet = new Map();
  const genesis = createGenesisTx(victor.address);
  const aliceFaucet = createFaucetTx(alice.address, "Alice");
  const bobFaucet = createFaucetTx(bob.address, "Bob");

  applyTransactionToUtxo(utxoSet, genesis);
  applyTransactionToUtxo(utxoSet, aliceFaucet);
  applyTransactionToUtxo(utxoSet, bobFaucet);

  const tx1 = createTransferTx(alice, bob.address, 30, "lunch", utxoSet);
  assert.equal(validateTransaction(tx1, utxoSet).valid, true);
  assert.equal(tx1.outputs.length, 2);
  assert.equal(tx1.outputs[0].amount, 30);
  assert.equal(tx1.outputs[1].amount, 70);

  const missingInput = buildSignedTx(
    "transfer",
    [{ txId: "0".repeat(64), outputIndex: 0 }],
    [{ address: bob.address, amount: 10, locked: false }],
    "missing",
    alice.privateKey
  );
  assert.equal(validateTransaction(missingInput, utxoSet).valid, false);

  const dupSameTx = buildSignedTx(
    "transfer",
    [
      { txId: aliceFaucet.id, outputIndex: 0 },
      { txId: aliceFaucet.id, outputIndex: 0 }
    ],
    [{ address: bob.address, amount: 200, locked: false }],
    "dup",
    alice.privateKey
  );
  assert.equal(validateTransaction(dupSameTx, utxoSet).valid, false);

  const dupPending = createTransferTx(alice, bob.address, 20, "second", utxoSet);
  assert.equal(validateTransaction(dupPending, utxoSet, [tx1]).valid, false);

  const wrongOwner = buildSignedTx(
    "transfer",
    [{ txId: aliceFaucet.id, outputIndex: 0 }],
    [{ address: bob.address, amount: 100, locked: false }],
    "steal",
    bob.privateKey
  );
  assert.equal(validateTransaction(wrongOwner, utxoSet, [], { expectedSender: bob.address }).valid, false);
  assert.equal(validateTransaction(wrongOwner, utxoSet).valid, false);

  const forgedSig = structuredClone(tx1);
  forgedSig.inputs[0].signature = "1234";
  assert.equal(validateTransaction(forgedSig, utxoSet).valid, false);

  const badZero = {
    type: "transfer",
    inputs: [{ txId: aliceFaucet.id, outputIndex: 0, signature: "aa" }],
    outputs: [{ address: bob.address, amount: 0, locked: false }],
    note: "zero",
    timestamp: new Date().toISOString()
  };
  badZero.id = calculateTxId(badZero);
  assert.equal(validateTransaction(badZero, utxoSet).valid, false);

  const badFloat = {
    type: "transfer",
    inputs: [{ txId: aliceFaucet.id, outputIndex: 0, signature: "aa" }],
    outputs: [{ address: bob.address, amount: 10.5, locked: false }],
    note: "float",
    timestamp: new Date().toISOString()
  };
  badFloat.id = calculateTxId(badFloat);
  assert.equal(validateTransaction(badFloat, utxoSet).valid, false);

  const badSum = buildSignedTx(
    "transfer",
    [{ txId: aliceFaucet.id, outputIndex: 0 }],
    [{ address: bob.address, amount: 90, locked: false }],
    "mismatch",
    alice.privateKey
  );
  assert.equal(validateTransaction(badSum, utxoSet).valid, false);

  const spendLocked = buildSignedTx(
    "transfer",
    [{ txId: genesis.id, outputIndex: 0 }],
    [{ address: bob.address, amount: 50, locked: false }],
    "locked",
    victor.privateKey
  );
  assert.equal(validateTransaction(spendLocked, utxoSet).valid, false);

  const unstakeLast = buildSignedTx(
    "unstake",
    [{ txId: genesis.id, outputIndex: 0 }],
    [{ address: victor.address, amount: 50, locked: false }],
    "last",
    victor.privateKey
  );
  assert.equal(validateTransaction(unstakeLast, utxoSet).valid, false);

  const bobStake = createStakeTx(bob, 50, "stake", utxoSet);
  assert.equal(validateTransaction(bobStake, utxoSet).valid, true);
  applyTransactionToUtxo(utxoSet, bobStake);
  assert.deepEqual(getBalance(utxoSet, bob.address), { available: 50, locked: 50, total: 100 });

  const victorUnstakeNow = createUnstakeTx(victor, 50, "ok now", utxoSet);
  assert.equal(validateTransaction(victorUnstakeNow, utxoSet).valid, true);
  applyTransactionToUtxo(utxoSet, victorUnstakeNow);
  assert.deepEqual(getBalance(utxoSet, victor.address), { available: 50, locked: 0, total: 50 });

  assert.throws(() => createUnstakeTx(bob, 50, "cannot remove last stake", utxoSet));
});
