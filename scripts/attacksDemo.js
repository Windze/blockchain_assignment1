const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Wallet } = require("../src/wallet/wallet");
const { PosBlockchainClient, verifyPosChain } = require("../src/pos/blockchain");
const { calculatePosBlockHash, calculateTxMerkleRoot } = require("../src/pos/block");
const { calculateTxId, buildSignedTx } = require("../src/pos/transaction");
const { sign } = require("../src/crypto/signature");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pos-attacks-"));
const chainPath = path.join(dir, "base.json");
const walletPath = path.join(dir, "wallet.json");

function saveCopy(name, state) {
  const target = path.join(dir, `${name}.json`);
  fs.writeFileSync(target, JSON.stringify(state, null, 2), "utf8");
  return JSON.parse(fs.readFileSync(target, "utf8"));
}

try {
  const wallet = new Wallet(walletPath);
  const client = new PosBlockchainClient(chainPath, wallet, "Victor");

  const { account: alice } = client.createAccount("Alice");
  const { account: bob } = client.createAccount("Bob");
  client.createBlock();

  client.sendCoins("Alice", "Bob", 30, "lunch");
  client.createBlock();

  client.stakeCoins("Bob", 50, "Bob stake");
  client.createBlock();

  const baseState = JSON.parse(fs.readFileSync(chainPath, "utf8"));
  const baseCheck = verifyPosChain(baseState.blocks);
  console.log(`Base chain valid: ${baseCheck.valid} (${baseCheck.blockCount} blocks, ${baseCheck.totalCoins} coins)`);
  console.log("");

  const changedAmount = saveCopy("attack_changed_amount", structuredClone(baseState));
  const transferTx = changedAmount.blocks[2].transactions[0];
  transferTx.outputs[0].amount = 300;
  transferTx.id = calculateTxId(transferTx);
  changedAmount.blocks[2].header.merkleRoot = calculateTxMerkleRoot(changedAmount.blocks[2].transactions);
  changedAmount.blocks[2].hash = calculatePosBlockHash(changedAmount.blocks[2].header);
  const validator2a = wallet.findByAddress(changedAmount.blocks[2].header.validator);
  changedAmount.blocks[2].header.signature = sign(changedAmount.blocks[2].hash, validator2a.privateKey);
  const res1 = verifyPosChain(changedAmount.blocks);
  console.log(`Attack 1 (Changed amount):   Block ${res1.blockIndex}: ${res1.reason}`);

  const doubleSpend = saveCopy("attack_double_spend", structuredClone(baseState));
  const aliceFaucetId = doubleSpend.blocks[1].transactions.find((t) => t.type === "faucet" && t.outputs[0].address === alice.address).id;
  const evilTx = buildSignedTx(
    "transfer",
    [{ txId: aliceFaucetId, outputIndex: 0 }],
    [{ address: bob.address, amount: 100, locked: false }],
    "double spend",
    alice.privateKey
  );
  doubleSpend.blocks[3].transactions.unshift(evilTx);
  doubleSpend.blocks[3].header.merkleRoot = calculateTxMerkleRoot(doubleSpend.blocks[3].transactions);
  doubleSpend.blocks[3].hash = calculatePosBlockHash(doubleSpend.blocks[3].header);
  const validator3 = wallet.findByAddress(doubleSpend.blocks[3].header.validator);
  doubleSpend.blocks[3].header.signature = sign(doubleSpend.blocks[3].hash, validator3.privateKey);
  const res2 = verifyPosChain(doubleSpend.blocks);
  console.log(`Attack 2 (Double spend):     Block ${res2.blockIndex}: ${res2.reason}`);

  const forgedSig = saveCopy("attack_forged_sig", structuredClone(baseState));
  forgedSig.blocks[2].transactions[0].inputs[0].signature = "deadbeef";
  forgedSig.blocks[2].header.merkleRoot = calculateTxMerkleRoot(forgedSig.blocks[2].transactions);
  forgedSig.blocks[2].hash = calculatePosBlockHash(forgedSig.blocks[2].header);
  const validator2 = wallet.findByAddress(forgedSig.blocks[2].header.validator);
  forgedSig.blocks[2].header.signature = sign(forgedSig.blocks[2].hash, validator2.privateKey);
  const res3 = verifyPosChain(forgedSig.blocks);
  console.log(`Attack 3 (Forged signature): Block ${res3.blockIndex}: ${res3.reason}`);

  const wrongValidator = saveCopy("attack_wrong_validator", structuredClone(baseState));
  wrongValidator.blocks[2].header.validator = alice.address;
  wrongValidator.blocks[2].hash = calculatePosBlockHash(wrongValidator.blocks[2].header);
  wrongValidator.blocks[2].header.signature = sign(wrongValidator.blocks[2].hash, alice.privateKey);
  const res4 = verifyPosChain(wrongValidator.blocks);
  console.log(`Attack 4 (Wrong validator):  Block ${res4.blockIndex}: ${res4.reason}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
