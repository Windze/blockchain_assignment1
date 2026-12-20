const { sha256 } = require("../hash/sha256");
const { getMerkleRoot } = require("./merkle");

const DIFFICULTY_PREFIX = "00";
const GENESIS_PREV_HASH = "0".repeat(64);
const MINING_REWARD = 50;

function serializeHeader(header) {
  return [
    header.index,
    header.timestamp,
    header.previousHash,
    header.merkleRoot,
    header.miner,
    header.nonce
  ].join("|");
}

function calculateBlockHash(header) {
  return sha256(serializeHeader(header));
}

function createGenesisBlock(timestamp = new Date().toISOString()) {
  const records = ["Genesis Block"];
  const header = {
    index: 0,
    timestamp,
    previousHash: GENESIS_PREV_HASH,
    merkleRoot: getMerkleRoot(records),
    miner: "Genesis",
    nonce: 0
  };
  return {
    header,
    hash: calculateBlockHash(header),
    records
  };
}

function mineBlock(index, previousHash, pendingRecords, miner, timestamp = new Date().toISOString()) {
  const rewardRecord = `Reward -> ${miner}: ${MINING_REWARD}`;
  const records = [rewardRecord, ...pendingRecords];
  const merkleRoot = getMerkleRoot(records);

  const header = {
    index,
    timestamp,
    previousHash,
    merkleRoot,
    miner,
    nonce: 0
  };

  let hash = calculateBlockHash(header);
  while (!hash.startsWith(DIFFICULTY_PREFIX)) {
    header.nonce += 1;
    hash = calculateBlockHash(header);
  }

  return {
    header,
    hash,
    records
  };
}

module.exports = {
  DIFFICULTY_PREFIX,
  GENESIS_PREV_HASH,
  MINING_REWARD,
  serializeHeader,
  calculateBlockHash,
  createGenesisBlock,
  mineBlock
};
