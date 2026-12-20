const {
  DIFFICULTY_PREFIX,
  GENESIS_PREV_HASH,
  calculateBlockHash,
  mineBlock
} = require("./block");
const { getMerkleRoot, getMerkleProof, verifyMerkleProof } = require("./merkle");
const { loadChainState, saveChainState } = require("./storage");

function verifyChain(blocks) {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return {
      valid: false,
      blockIndex: 0,
      reason: "Blockchain is empty"
    };
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block || !block.header || !Array.isArray(block.records)) {
      return {
        valid: false,
        blockIndex: i,
        reason: "Block structure is invalid"
      };
    }

    if (block.header.index !== i) {
      return {
        valid: false,
        blockIndex: i,
        reason: `Expected block number ${i}, found ${block.header.index}`
      };
    }

    const expectedPrevHash = i === 0 ? GENESIS_PREV_HASH : blocks[i - 1].hash;
    if (block.header.previousHash !== expectedPrevHash) {
      return {
        valid: false,
        blockIndex: i,
        reason: "Previous block hash does not match"
      };
    }

    const expectedMerkleRoot = getMerkleRoot(block.records);
    if (block.header.merkleRoot !== expectedMerkleRoot) {
      return {
        valid: false,
        blockIndex: i,
        reason: "Merkle root does not match records"
      };
    }

    const expectedHash = calculateBlockHash(block.header);
    if (block.hash !== expectedHash) {
      return {
        valid: false,
        blockIndex: i,
        reason: "Block hash does not match header"
      };
    }

    if (i > 0 && !block.hash.startsWith(DIFFICULTY_PREFIX)) {
      return {
        valid: false,
        blockIndex: i,
        reason: `Block hash does not start with ${DIFFICULTY_PREFIX}`
      };
    }
  }

  return { valid: true };
}

class BlockchainClient {
  constructor(filePath, minerName) {
    this.filePath = filePath;
    this.minerName = minerName;
    loadChainState(this.filePath);
  }

  readState() {
    return loadChainState(this.filePath);
  }

  addRecord(record) {
    const text = String(record).trim();
    if (!text) {
      throw new Error("Record cannot be empty");
    }
    const state = this.readState();
    state.pending.push(text);
    saveChainState(this.filePath, state);
    return text;
  }

  getPendingRecords() {
    const state = this.readState();
    return state.pending;
  }

  mine() {
    const state = this.readState();
    const lastBlock = state.blocks[state.blocks.length - 1];
    const newBlock = mineBlock(
      state.blocks.length,
      lastBlock.hash,
      state.pending,
      this.minerName
    );
    state.blocks.push(newBlock);
    state.pending = [];
    saveChainState(this.filePath, state);
    return newBlock;
  }

  verify() {
    const state = this.readState();
    return verifyChain(state.blocks);
  }

  getBlocks() {
    const state = this.readState();
    return state.blocks;
  }

  createProof(blockIndex, recordIndex) {
    const state = this.readState();
    const block = state.blocks.find((item) => item.header.index === blockIndex);
    if (!block) {
      throw new Error(`Block #${blockIndex} not found`);
    }
    if (recordIndex < 0 || recordIndex >= block.records.length) {
      throw new Error(`Record #${recordIndex} not found in block #${blockIndex}`);
    }
    const record = block.records[recordIndex];
    const proof = getMerkleProof(block.records, recordIndex);
    const savedRoot = block.header.merkleRoot;
    const valid = verifyMerkleProof(record, proof, savedRoot);
    return {
      blockIndex,
      recordIndex,
      record,
      savedRoot,
      proof,
      valid
    };
  }
}

module.exports = {
  BlockchainClient,
  verifyChain
};
