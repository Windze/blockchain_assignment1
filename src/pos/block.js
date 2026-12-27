const { sha256 } = require("../hash/sha256");
const { getMerkleRoot } = require("../blockchain/merkle");
const { sign } = require("../crypto/signature");
const { createGenesisTx, createRewardTx } = require("./transaction");

const GENESIS_PREV_HASH = "0".repeat(64);

function serializePosHeader(header) {
  return [
    header.index,
    header.timestamp,
    header.previousHash,
    header.merkleRoot,
    header.validator
  ].join("|");
}

function calculatePosBlockHash(header) {
  return sha256(serializePosHeader(header));
}

function calculateTxMerkleRoot(transactions) {
  return getMerkleRoot(transactions.map((tx) => tx.id));
}

function createPosGenesisBlock(validatorAddress, timestamp = new Date().toISOString()) {
  const genesisTx = createGenesisTx(validatorAddress, timestamp);
  const transactions = [genesisTx];
  const header = {
    index: 0,
    timestamp,
    previousHash: GENESIS_PREV_HASH,
    merkleRoot: calculateTxMerkleRoot(transactions),
    validator: validatorAddress,
    signature: ""
  };
  return {
    header,
    hash: calculatePosBlockHash(header),
    transactions
  };
}

function createPosBlock(index, previousHash, pendingTransactions, validatorAccount, timestamp = new Date().toISOString()) {
  const rewardTx = createRewardTx(validatorAccount.address, index, timestamp);
  const transactions = [...pendingTransactions, rewardTx];
  const header = {
    index,
    timestamp,
    previousHash,
    merkleRoot: calculateTxMerkleRoot(transactions),
    validator: validatorAccount.address,
    signature: ""
  };
  const hash = calculatePosBlockHash(header);
  header.signature = sign(hash, validatorAccount.privateKey);
  return {
    header,
    hash,
    transactions
  };
}

module.exports = {
  GENESIS_PREV_HASH,
  serializePosHeader,
  calculatePosBlockHash,
  calculateTxMerkleRoot,
  createPosGenesisBlock,
  createPosBlock
};
