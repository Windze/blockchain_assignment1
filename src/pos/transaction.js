const { sha256 } = require("../hash/sha256");
const { addressToPublicKey } = require("../crypto/rsa");
const { sign, verify } = require("../crypto/signature");
const { utxoKey, getUtxosForAddress, getTotalLocked } = require("./utxo");

const GENESIS_STAKE = 50;
const FAUCET_AMOUNT = 100;
const BLOCK_REWARD = 10;

const NO_INPUT_TYPES = new Set(["genesis", "faucet", "reward"]);
const USER_TYPES = new Set(["transfer", "stake", "unstake"]);

function isPositiveWholeNumber(value) {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function getSigningPayload(tx) {
  return JSON.stringify({
    type: tx.type,
    inputs: (tx.inputs || []).map((input) => ({
      txId: input.txId,
      outputIndex: input.outputIndex
    })),
    outputs: (tx.outputs || []).map((output) => ({
      address: output.address,
      amount: output.amount,
      locked: Boolean(output.locked)
    })),
    note: tx.note || ""
  });
}

function calculateTxId(tx) {
  return sha256(
    JSON.stringify({
      type: tx.type,
      inputs: (tx.inputs || []).map((input) => ({
        txId: input.txId,
        outputIndex: input.outputIndex
      })),
      outputs: (tx.outputs || []).map((output) => ({
        address: output.address,
        amount: output.amount,
        locked: Boolean(output.locked)
      })),
      note: tx.note || "",
      timestamp: tx.timestamp
    })
  );
}

function buildSignedTx(type, inputRefs, outputs, note, privateKey, timestamp = new Date().toISOString()) {
  const draft = {
    type,
    inputs: inputRefs.map((ref) => ({ txId: ref.txId, outputIndex: ref.outputIndex })),
    outputs: outputs.map((output) => ({
      address: output.address,
      amount: output.amount,
      locked: Boolean(output.locked)
    })),
    note: String(note || ""),
    timestamp
  };
  const payload = getSigningPayload(draft);
  const signature = sign(payload, privateKey);
  draft.inputs = draft.inputs.map((input) => ({
    ...input,
    signature
  }));
  draft.id = calculateTxId(draft);
  return draft;
}

function createSystemTx(type, address, amount, locked, note, timestamp = new Date().toISOString()) {
  const tx = {
    type,
    inputs: [],
    outputs: [
      {
        address,
        amount,
        locked: Boolean(locked)
      }
    ],
    note: String(note || ""),
    timestamp
  };
  tx.id = calculateTxId(tx);
  return tx;
}

function createGenesisTx(validatorAddress, timestamp = new Date().toISOString()) {
  return createSystemTx("genesis", validatorAddress, GENESIS_STAKE, true, "Genesis stake", timestamp);
}

function createFaucetTx(address, name, timestamp = new Date().toISOString()) {
  return createSystemTx("faucet", address, FAUCET_AMOUNT, false, `Faucet for ${name}`, timestamp);
}

function createRewardTx(validatorAddress, blockIndex, timestamp = new Date().toISOString()) {
  return createSystemTx("reward", validatorAddress, BLOCK_REWARD, false, `Reward for block #${blockIndex}`, timestamp);
}

function getPendingSpentKeys(pendingTxs) {
  const spent = new Set();
  for (const tx of pendingTxs || []) {
    if (Array.isArray(tx.inputs)) {
      for (const input of tx.inputs) {
        spent.add(utxoKey(input.txId, input.outputIndex));
      }
    }
  }
  return spent;
}

function selectCoins(utxoSet, address, amount, lockedOnly, pendingTxs) {
  const reserved = getPendingSpentKeys(pendingTxs);
  const candidates = getUtxosForAddress(utxoSet, address, lockedOnly).filter(
    (utxo) => !reserved.has(utxoKey(utxo.txId, utxo.outputIndex))
  );
  const selected = [];
  let sum = 0;
  for (const utxo of candidates) {
    selected.push(utxo);
    sum += utxo.amount;
    if (sum >= amount) {
      break;
    }
  }
  return { selected, sum };
}

function createTransferTx(senderAccount, receiverAddress, amount, note, utxoSet, pendingTxs = []) {
  if (!isPositiveWholeNumber(amount)) {
    throw new Error("Amount must be a positive whole number");
  }
  const { selected, sum } = selectCoins(utxoSet, senderAccount.address, amount, false, pendingTxs);
  if (sum < amount) {
    throw new Error(`Insufficient available balance: have ${sum}, need ${amount}`);
  }
  const outputs = [{ address: receiverAddress, amount, locked: false }];
  if (sum > amount) {
    outputs.push({ address: senderAccount.address, amount: sum - amount, locked: false });
  }
  return buildSignedTx("transfer", selected, outputs, note, senderAccount.privateKey);
}

function createStakeTx(account, amount, note, utxoSet, pendingTxs = []) {
  if (!isPositiveWholeNumber(amount)) {
    throw new Error("Amount must be a positive whole number");
  }
  const { selected, sum } = selectCoins(utxoSet, account.address, amount, false, pendingTxs);
  if (sum < amount) {
    throw new Error(`Insufficient available balance to stake: have ${sum}, need ${amount}`);
  }
  const outputs = [{ address: account.address, amount, locked: true }];
  if (sum > amount) {
    outputs.push({ address: account.address, amount: sum - amount, locked: false });
  }
  return buildSignedTx("stake", selected, outputs, note, account.privateKey);
}

function createUnstakeTx(account, amount, note, utxoSet, pendingTxs = []) {
  if (!isPositiveWholeNumber(amount)) {
    throw new Error("Amount must be a positive whole number");
  }
  const { selected, sum } = selectCoins(utxoSet, account.address, amount, true, pendingTxs);
  if (sum < amount) {
    throw new Error(`Insufficient locked balance to unstake: have ${sum}, need ${amount}`);
  }
  const outputs = [{ address: account.address, amount, locked: false }];
  if (sum > amount) {
    outputs.push({ address: account.address, amount: sum - amount, locked: true });
  }
  const tx = buildSignedTx("unstake", selected, outputs, note, account.privateKey);
  const check = validateTransaction(tx, utxoSet, pendingTxs, { expectedSender: account.address });
  if (!check.valid) {
    throw new Error(check.reason);
  }
  return tx;
}

function validateTransaction(tx, utxoSet, pendingTxs = [], options = {}) {
  if (!tx || typeof tx !== "object") {
    return { valid: false, reason: "Transaction must be an object" };
  }
  if (!Array.isArray(tx.inputs) || !Array.isArray(tx.outputs) || tx.outputs.length === 0) {
    return { valid: false, reason: "Transaction inputs or outputs are invalid" };
  }
  if (tx.id !== calculateTxId(tx)) {
    return { valid: false, reason: "Transaction ID does not match contents" };
  }

  for (const output of tx.outputs) {
    if (!output || typeof output.address !== "string" || !output.address) {
      return { valid: false, reason: "Output receiver address is invalid" };
    }
    if (!isPositiveWholeNumber(output.amount)) {
      return { valid: false, reason: "Output amount must be a positive whole number" };
    }
  }

  if (NO_INPUT_TYPES.has(tx.type)) {
    if (tx.inputs.length !== 0) {
      return { valid: false, reason: `${tx.type} transaction cannot have inputs` };
    }
    if (tx.outputs.length !== 1) {
      return { valid: false, reason: `${tx.type} transaction must have exactly one output` };
    }
    if (tx.type === "genesis" && (tx.outputs[0].amount !== GENESIS_STAKE || !tx.outputs[0].locked)) {
      return { valid: false, reason: "Genesis transaction must create 50 locked coins" };
    }
    if (tx.type === "faucet" && (tx.outputs[0].amount !== FAUCET_AMOUNT || tx.outputs[0].locked)) {
      return { valid: false, reason: "Faucet transaction must create 100 unlocked coins" };
    }
    if (tx.type === "reward" && (tx.outputs[0].amount !== BLOCK_REWARD || tx.outputs[0].locked)) {
      return { valid: false, reason: "Reward transaction must create 10 unlocked coins" };
    }
    return { valid: true };
  }

  if (!USER_TYPES.has(tx.type)) {
    return { valid: false, reason: `Unknown transaction type: ${tx.type}` };
  }
  if (tx.inputs.length === 0) {
    return { valid: false, reason: "Transaction must have at least one input" };
  }

  const pendingSpent = getPendingSpentKeys(pendingTxs);
  const seenInputs = new Set();
  const payload = getSigningPayload(tx);
  let inputSum = 0;
  let lockedInputSum = 0;
  let firstOwner = null;

  for (const input of tx.inputs) {
    const key = utxoKey(input.txId, input.outputIndex);
    if (seenInputs.has(key)) {
      return { valid: false, reason: "Duplicate input inside the same transaction" };
    }
    seenInputs.add(key);

    if (pendingSpent.has(key)) {
      return { valid: false, reason: "Output is already used by a waiting transaction" };
    }

    const utxo = utxoSet.get(key);
    if (!utxo) {
      return { valid: false, reason: "Input does not exist or is already spent" };
    }

    if (options.expectedSender && utxo.address !== options.expectedSender) {
      return { valid: false, reason: "Input does not belong to the sender" };
    }

    if (firstOwner === null) {
      firstOwner = utxo.address;
    } else if (utxo.address !== firstOwner) {
      return { valid: false, reason: "Input does not belong to the sender" };
    }

    if ((tx.type === "transfer" || tx.type === "stake") && utxo.locked) {
      return { valid: false, reason: `Cannot spend a locked output in a ${tx.type} transaction` };
    }
    if (tx.type === "unstake" && !utxo.locked) {
      return { valid: false, reason: "Unstake transaction must spend locked outputs" };
    }

    let pubKey;
    try {
      pubKey = addressToPublicKey(utxo.address);
    } catch {
      return { valid: false, reason: "Input owner address is invalid" };
    }

    if (!verify(payload, input.signature, pubKey)) {
      return { valid: false, reason: "Wrong transaction signature" };
    }

    inputSum += utxo.amount;
    if (utxo.locked) {
      lockedInputSum += utxo.amount;
    }
  }

  let outputSum = 0;
  let lockedOutputSum = 0;
  for (const output of tx.outputs) {
    outputSum += output.amount;
    if (output.locked) {
      lockedOutputSum += output.amount;
    }
  }

  if (inputSum !== outputSum) {
    return { valid: false, reason: `Input sum (${inputSum}) does not equal output sum (${outputSum})` };
  }

  if (tx.type === "stake") {
    for (const output of tx.outputs) {
      if (output.address !== firstOwner) {
        return { valid: false, reason: "Stake outputs must belong to the sender" };
      }
    }
    if (lockedOutputSum === 0) {
      return { valid: false, reason: "Stake transaction must lock coins" };
    }
  }

  if (tx.type === "unstake") {
    for (const output of tx.outputs) {
      if (output.address !== firstOwner) {
        return { valid: false, reason: "Unstake outputs must belong to the sender" };
      }
    }
    let pendingLockedRemoved = 0;
    for (const ptx of pendingTxs || []) {
      if (ptx.type === "unstake") {
        for (const pIn of ptx.inputs) {
          const pu = utxoSet.get(utxoKey(pIn.txId, pIn.outputIndex));
          if (pu && pu.locked) {
            pendingLockedRemoved += pu.amount;
          }
        }
        for (const pOut of ptx.outputs) {
          if (pOut.locked) {
            pendingLockedRemoved -= pOut.amount;
          }
        }
      }
    }
    const remainingLocked = getTotalLocked(utxoSet) - pendingLockedRemoved - lockedInputSum + lockedOutputSum;
    if (remainingLocked <= 0) {
      return { valid: false, reason: "Unstake would leave no locked coins in the system" };
    }
  }

  return { valid: true };
}

module.exports = {
  GENESIS_STAKE,
  FAUCET_AMOUNT,
  BLOCK_REWARD,
  getSigningPayload,
  calculateTxId,
  buildSignedTx,
  createGenesisTx,
  createFaucetTx,
  createRewardTx,
  createTransferTx,
  createStakeTx,
  createUnstakeTx,
  validateTransaction
};
