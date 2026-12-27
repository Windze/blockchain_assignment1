const { addressToPublicKey, shortAddress } = require("../crypto/rsa");
const { verify } = require("../crypto/signature");
const {
  GENESIS_STAKE,
  FAUCET_AMOUNT,
  BLOCK_REWARD,
  createFaucetTx,
  createTransferTx,
  createStakeTx,
  createUnstakeTx,
  validateTransaction
} = require("./transaction");
const {
  applyTransactionToUtxo,
  buildUtxoSet,
  getBalance,
  getStakesByAddress,
  getTotalCoins
} = require("./utxo");
const { selectValidator } = require("./validator");
const {
  GENESIS_PREV_HASH,
  calculatePosBlockHash,
  calculateTxMerkleRoot,
  createPosBlock
} = require("./block");
const { loadPosState, savePosState } = require("./storage");

function verifyPosChain(blocks) {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return { valid: false, blockIndex: 0, reason: "Blockchain is empty" };
  }

  const utxoSet = new Map();
  const faucetAccounts = new Set();
  let genesisValidator = null;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block || !block.header || !Array.isArray(block.transactions)) {
      return { valid: false, blockIndex: i, reason: "Invalid block structure" };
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
      return { valid: false, blockIndex: i, reason: "Previous block hash does not match" };
    }

    const expectedMerkleRoot = calculateTxMerkleRoot(block.transactions);
    if (block.header.merkleRoot !== expectedMerkleRoot) {
      return { valid: false, blockIndex: i, reason: "Merkle root does not match transactions" };
    }

    const expectedBlockHash = calculatePosBlockHash(block.header);
    if (block.hash !== expectedBlockHash) {
      return { valid: false, blockIndex: i, reason: "Block hash does not match header" };
    }

    if (i === 0) {
      if (block.transactions.length !== 1 || block.transactions[0].type !== "genesis") {
        return { valid: false, blockIndex: 0, reason: "Genesis block must contain exactly one genesis transaction" };
      }
      const gTx = block.transactions[0];
      const gCheck = validateTransaction(gTx, utxoSet, []);
      if (!gCheck.valid) {
        return { valid: false, blockIndex: 0, reason: gCheck.reason };
      }
      genesisValidator = gTx.outputs[0].address;
      if (block.header.validator !== genesisValidator) {
        return { valid: false, blockIndex: 0, reason: "Genesis validator does not match genesis output" };
      }
      applyTransactionToUtxo(utxoSet, gTx);
      continue;
    }

    let expectedValidator;
    try {
      expectedValidator = selectValidator(blocks[i - 1].hash, i, getStakesByAddress(utxoSet));
    } catch (error) {
      return { valid: false, blockIndex: i, reason: error.message };
    }

    if (block.header.validator !== expectedValidator.address) {
      return {
        valid: false,
        blockIndex: i,
        reason: `Wrong validator: expected ${shortAddress(expectedValidator.address)}, got ${shortAddress(block.header.validator)}`
      };
    }

    let validatorPubKey;
    try {
      validatorPubKey = addressToPublicKey(block.header.validator);
    } catch {
      return { valid: false, blockIndex: i, reason: "Validator address is invalid" };
    }

    if (!verify(block.hash, block.header.signature, validatorPubKey)) {
      return { valid: false, blockIndex: i, reason: "Wrong block signature" };
    }

    let rewardCount = 0;

    for (const tx of block.transactions) {
      const txCheck = validateTransaction(tx, utxoSet, []);
      if (!txCheck.valid) {
        return { valid: false, blockIndex: i, reason: txCheck.reason };
      }

      if (tx.type === "genesis") {
        return { valid: false, blockIndex: i, reason: "Genesis transaction is only allowed in block 0" };
      }

      if (tx.type === "faucet") {
        const receiver = tx.outputs[0].address;
        if (receiver === genesisValidator) {
          return { valid: false, blockIndex: i, reason: "Starting validator cannot receive faucet coins" };
        }
        if (faucetAccounts.has(receiver)) {
          return { valid: false, blockIndex: i, reason: "Account already received a faucet transaction" };
        }
        faucetAccounts.add(receiver);
      }

      if (tx.type === "reward") {
        if (tx.outputs[0].address !== block.header.validator) {
          return { valid: false, blockIndex: i, reason: "Reward must be paid to the block validator" };
        }
        rewardCount += 1;
      }

      applyTransactionToUtxo(utxoSet, tx);
    }

    if (rewardCount !== 1) {
      return {
        valid: false,
        blockIndex: i,
        reason: `Block must contain exactly 1 reward transaction, found ${rewardCount}`
      };
    }

    const expectedTotalCoins = GENESIS_STAKE + FAUCET_AMOUNT * faucetAccounts.size + BLOCK_REWARD * i;
    const actualTotalCoins = getTotalCoins(utxoSet);
    if (actualTotalCoins !== expectedTotalCoins) {
      return {
        valid: false,
        blockIndex: i,
        reason: `Total coins mismatch: expected ${expectedTotalCoins}, found ${actualTotalCoins}`
      };
    }
  }

  return {
    valid: true,
    blockCount: blocks.length,
    accountsCount: faucetAccounts.size,
    totalCoins: getTotalCoins(utxoSet)
  };
}

class PosBlockchainClient {
  constructor(filePath, wallet, startingValidatorName = "Victor") {
    this.filePath = filePath;
    this.wallet = wallet;
    this.startingValidatorName = startingValidatorName;
    loadPosState(this.filePath, this.wallet, this.startingValidatorName);
  }

  readState() {
    return loadPosState(this.filePath, this.wallet, this.startingValidatorName);
  }

  formatAccount(address, directory) {
    const name = directory && directory[address] ? directory[address] : "Unknown";
    return `${name} (${shortAddress(address)})`;
  }

  createAccount(name) {
    const state = this.readState();
    const account = this.wallet.createAccount(name);
    const faucetTx = createFaucetTx(account.address, account.name);
    state.directory[account.address] = account.name;
    state.pending.push(faucetTx);
    savePosState(this.filePath, state);
    return { account, faucetTx };
  }

  getAccountsOverview() {
    const state = this.readState();
    const utxoSet = buildUtxoSet(state.blocks);
    const walletAccounts = this.wallet.getAccounts();
    const walletAddresses = new Set(walletAccounts.map((a) => a.address));
    const addresses = new Set([
      ...Object.keys(state.directory || {}),
      ...walletAccounts.map((a) => a.address)
    ]);

    const items = [];
    for (const address of addresses) {
      const balance = getBalance(utxoSet, address);
      items.push({
        name: state.directory[address] || "Unknown",
        address,
        short: shortAddress(address),
        available: balance.available,
        locked: balance.locked,
        total: balance.total,
        inWallet: walletAddresses.has(address)
      });
    }
    return items;
  }

  resolveAddress(input, state) {
    const target = String(input).trim();
    if (!target) {
      return null;
    }
    if (state.directory[target]) {
      return target;
    }
    const lower = target.toLowerCase();
    for (const [address, name] of Object.entries(state.directory)) {
      if (name.toLowerCase() === lower) {
        return address;
      }
    }
    const inWallet = this.wallet.findByName(target);
    if (inWallet) {
      return inWallet.address;
    }
    return target;
  }

  submitPendingTx(tx, state, utxoSet, expectedSender) {
    const check = validateTransaction(tx, utxoSet, state.pending, { expectedSender });
    if (!check.valid) {
      throw new Error(check.reason);
    }
    state.pending.push(tx);
    savePosState(this.filePath, state);
    return tx;
  }

  sendCoins(senderIdentifier, receiverIdentifier, amount, note = "") {
    const state = this.readState();
    const utxoSet = buildUtxoSet(state.blocks);
    const senderAddress = this.resolveAddress(senderIdentifier, state);
    const senderAccount = this.wallet.findByAddress(senderAddress);
    if (!senderAccount) {
      throw new Error("Sender account private key is not in this wallet");
    }
    const receiverAddress = this.resolveAddress(receiverIdentifier, state);
    if (!receiverAddress) {
      throw new Error("Receiver account not found");
    }
    const tx = createTransferTx(senderAccount, receiverAddress, amount, note, utxoSet, state.pending);
    return this.submitPendingTx(tx, state, utxoSet, senderAccount.address);
  }

  stakeCoins(accountIdentifier, amount, note = "stake") {
    const state = this.readState();
    const utxoSet = buildUtxoSet(state.blocks);
    const address = this.resolveAddress(accountIdentifier, state);
    const account = this.wallet.findByAddress(address);
    if (!account) {
      throw new Error("Account private key is not in this wallet");
    }
    const tx = createStakeTx(account, amount, note, utxoSet, state.pending);
    return this.submitPendingTx(tx, state, utxoSet, account.address);
  }

  unstakeCoins(accountIdentifier, amount, note = "unstake") {
    const state = this.readState();
    const utxoSet = buildUtxoSet(state.blocks);
    const address = this.resolveAddress(accountIdentifier, state);
    const account = this.wallet.findByAddress(address);
    if (!account) {
      throw new Error("Account private key is not in this wallet");
    }
    const tx = createUnstakeTx(account, amount, note, utxoSet, state.pending);
    return this.submitPendingTx(tx, state, utxoSet, account.address);
  }

  getPendingTransactions() {
    const state = this.readState();
    return {
      pending: state.pending,
      directory: state.directory
    };
  }

  getNextValidator() {
    const state = this.readState();
    const lastBlock = state.blocks[state.blocks.length - 1];
    const utxoSet = buildUtxoSet(state.blocks);
    const chosen = selectValidator(lastBlock.hash, state.blocks.length, getStakesByAddress(utxoSet));
    return {
      ...chosen,
      name: state.directory[chosen.address] || "Unknown",
      label: this.formatAccount(chosen.address, state.directory)
    };
  }

  createBlock() {
    const state = this.readState();
    const lastBlock = state.blocks[state.blocks.length - 1];
    const utxoSet = buildUtxoSet(state.blocks);
    const stakes = getStakesByAddress(utxoSet);
    const chosen = selectValidator(lastBlock.hash, state.blocks.length, stakes);
    const validatorLabel = this.formatAccount(chosen.address, state.directory);
    const validatorAccount = this.wallet.findByAddress(chosen.address);

    if (!validatorAccount) {
      return {
        created: false,
        reason: `Waiting for validator ${validatorLabel} — this wallet does not have the private key`,
        chosen: {
          ...chosen,
          label: validatorLabel,
          name: state.directory[chosen.address] || "Unknown"
        }
      };
    }

    const accepted = [];
    for (const tx of state.pending) {
      const check = validateTransaction(tx, utxoSet, accepted);
      if (check.valid) {
        accepted.push(tx);
      }
    }

    const block = createPosBlock(state.blocks.length, lastBlock.hash, accepted, validatorAccount);
    state.blocks.push(block);
    state.pending = [];
    savePosState(this.filePath, state);

    return {
      created: true,
      block,
      chosen: {
        ...chosen,
        label: validatorLabel,
        name: state.directory[chosen.address] || "Unknown"
      }
    };
  }

  verify() {
    const state = this.readState();
    return verifyPosChain(state.blocks);
  }

  getBlocks() {
    const state = this.readState();
    return {
      blocks: state.blocks,
      directory: state.directory
    };
  }

  findTransactionById(txId) {
    const state = this.readState();
    const query = String(txId).trim();

    for (const block of state.blocks) {
      const found = block.transactions.find((tx) => tx.id === query || tx.id.startsWith(query));
      if (found) {
        return {
          status: "confirmed",
          blockIndex: block.header.index,
          transaction: found,
          directory: state.directory
        };
      }
    }

    const pendingFound = state.pending.find((tx) => tx.id === query || tx.id.startsWith(query));
    if (pendingFound) {
      return {
        status: "waiting",
        blockIndex: null,
        transaction: pendingFound,
        directory: state.directory
      };
    }

    return null;
  }

  getTransactionsForAccount(identifier) {
    const state = this.readState();
    const address = this.resolveAddress(identifier, state);
    if (!address) {
      throw new Error("Account not found");
    }

    const outputOwners = new Map();
    const results = [];

    const scanTx = (tx, status, blockIndex) => {
      let involved = false;
      for (const output of tx.outputs) {
        if (output.address === address) {
          involved = true;
        }
      }
      for (const input of tx.inputs) {
        const prevOwner = outputOwners.get(`${input.txId}:${input.outputIndex}`);
        if (prevOwner === address) {
          involved = true;
        }
      }
      if (involved) {
        results.push({ status, blockIndex, transaction: tx });
      }
      tx.outputs.forEach((output, idx) => {
        outputOwners.set(`${tx.id}:${idx}`, output.address);
      });
    };

    for (const block of state.blocks) {
      for (const tx of block.transactions) {
        scanTx(tx, "confirmed", block.header.index);
      }
    }
    for (const tx of state.pending) {
      scanTx(tx, "waiting", null);
    }

    return {
      address,
      label: this.formatAccount(address, state.directory),
      transactions: results,
      directory: state.directory
    };
  }
}

module.exports = {
  PosBlockchainClient,
  verifyPosChain
};
