const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { BlockchainClient, verifyChain } = require("../src/blockchain/blockchain");
const { calculateBlockHash } = require("../src/blockchain/block");
const { getMerkleRoot, verifyMerkleProof } = require("../src/blockchain/merkle");

function createTempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bc-test-"));
  return {
    dir,
    filePath: path.join(dir, "blockchain.json")
  };
}

function cleanupTemp(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

test("creates Genesis Block, adds records, mines with reward first, and verifies", () => {
  const { dir, filePath } = createTempFile();
  try {
    const miner1 = new BlockchainClient(filePath, "Miner1");
    assert.equal(miner1.getBlocks().length, 1);
    assert.equal(miner1.getBlocks()[0].header.index, 0);

    miner1.addRecord("Alice -> Bob: 30");
    miner1.addRecord("Bob -> Carol: 15");
    miner1.addRecord("Carol -> Alice: 5");
    assert.equal(miner1.getPendingRecords().length, 3);

    const block1 = miner1.mine();
    assert.equal(block1.header.index, 1);
    assert.equal(block1.header.miner, "Miner1");
    assert.equal(block1.records.length, 4);
    assert.equal(block1.records[0], "Reward -> Miner1: 50");
    assert.ok(block1.hash.startsWith("00"));
    assert.equal(miner1.getPendingRecords().length, 0);
    assert.deepEqual(miner1.verify(), { valid: true });
  } finally {
    cleanupTemp(dir);
  }
});

test("supports two clients sharing the same file and Merkle proof checks", () => {
  const { dir, filePath } = createTempFile();
  try {
    const miner1 = new BlockchainClient(filePath, "Miner1");
    const miner2 = new BlockchainClient(filePath, "Miner2");

    miner1.addRecord("Alice -> Bob: 30");
    miner1.addRecord("Bob -> Carol: 10");
    miner1.addRecord("Carol -> Alice: 2");
    miner1.mine();

    assert.deepEqual(miner2.verify(), { valid: true });

    miner2.addRecord("Alice -> Carol: 8");
    const block2 = miner2.mine();
    assert.equal(block2.header.index, 2);
    assert.equal(block2.header.miner, "Miner2");
    assert.equal(block2.records[0], "Reward -> Miner2: 50");

    assert.deepEqual(miner1.verify(), { valid: true });
    assert.equal(miner1.getBlocks().length, 3);

    const proofResult = miner1.createProof(1, 1);
    assert.equal(proofResult.record, "Alice -> Bob: 30");
    assert.equal(proofResult.valid, true);
    assert.equal(
      verifyMerkleProof("Alice -> Bob: 30", proofResult.proof, proofResult.savedRoot),
      true
    );
    assert.equal(
      verifyMerkleProof("Alice -> Bob: 999", proofResult.proof, proofResult.savedRoot),
      false
    );
  } finally {
    cleanupTemp(dir);
  }
});

test("detects tampered record, wrong hash, broken link, wrong order, and invalid PoW", () => {
  const { dir, filePath } = createTempFile();
  try {
    const miner = new BlockchainClient(filePath, "Miner1");
    miner.addRecord("Alice -> Bob: 30");
    miner.mine();
    miner.addRecord("Bob -> Carol: 10");
    miner.mine();

    const base = JSON.parse(fs.readFileSync(filePath, "utf8")).blocks;

    const tamperedRecord = structuredClone(base);
    tamperedRecord[1].records[1] = "Alice -> Bob: 300";
    assert.equal(verifyChain(tamperedRecord).valid, false);
    assert.equal(verifyChain(tamperedRecord).blockIndex, 1);

    const tamperedHash = structuredClone(base);
    tamperedHash[1].hash = "00" + "a".repeat(62);
    assert.equal(verifyChain(tamperedHash).valid, false);
    assert.equal(verifyChain(tamperedHash).blockIndex, 1);

    const brokenPrev = structuredClone(base);
    brokenPrev[2].header.previousHash = "f".repeat(64);
    brokenPrev[2].hash = calculateBlockHash(brokenPrev[2].header);
    assert.equal(verifyChain(brokenPrev).valid, false);
    assert.equal(verifyChain(brokenPrev).blockIndex, 2);

    const wrongOrder = structuredClone(base);
    wrongOrder[2].header.index = 5;
    assert.equal(verifyChain(wrongOrder).valid, false);
    assert.equal(verifyChain(wrongOrder).blockIndex, 2);

    const badPow = structuredClone(base);
    badPow[1].records[1] = "Alice -> Bob: 31";
    badPow[1].header.merkleRoot = getMerkleRoot(badPow[1].records);
    badPow[1].header.nonce = 0;
    badPow[1].hash = calculateBlockHash(badPow[1].header);
    while (badPow[1].hash.startsWith("00")) {
      badPow[1].header.nonce += 1;
      badPow[1].hash = calculateBlockHash(badPow[1].header);
    }
    const powResult = verifyChain(badPow);
    assert.equal(powResult.valid, false);
    assert.equal(powResult.blockIndex, 1);
  } finally {
    cleanupTemp(dir);
  }
});
