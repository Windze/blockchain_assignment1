function utxoKey(txId, outputIndex) {
  return `${txId}:${outputIndex}`;
}

function applyTransactionToUtxo(utxoSet, tx) {
  if (Array.isArray(tx.inputs)) {
    for (const input of tx.inputs) {
      utxoSet.delete(utxoKey(input.txId, input.outputIndex));
    }
  }
  if (Array.isArray(tx.outputs)) {
    tx.outputs.forEach((output, outputIndex) => {
      utxoSet.set(utxoKey(tx.id, outputIndex), {
        txId: tx.id,
        outputIndex,
        address: output.address,
        amount: output.amount,
        locked: Boolean(output.locked)
      });
    });
  }
}

function buildUtxoSet(blocks) {
  const utxoSet = new Map();
  for (const block of blocks) {
    for (const tx of block.transactions) {
      applyTransactionToUtxo(utxoSet, tx);
    }
  }
  return utxoSet;
}

function getUtxosForAddress(utxoSet, address, lockedOnly = null) {
  const items = [];
  for (const utxo of utxoSet.values()) {
    if (utxo.address !== address) {
      continue;
    }
    if (lockedOnly !== null && utxo.locked !== lockedOnly) {
      continue;
    }
    items.push(utxo);
  }
  return items;
}

function getBalance(utxoSet, address) {
  let available = 0;
  let locked = 0;
  for (const utxo of utxoSet.values()) {
    if (utxo.address !== address) {
      continue;
    }
    if (utxo.locked) {
      locked += utxo.amount;
    } else {
      available += utxo.amount;
    }
  }
  return {
    available,
    locked,
    total: available + locked
  };
}

function getStakesByAddress(utxoSet) {
  const stakes = new Map();
  for (const utxo of utxoSet.values()) {
    if (!utxo.locked) {
      continue;
    }
    stakes.set(utxo.address, (stakes.get(utxo.address) || 0) + utxo.amount);
  }
  return stakes;
}

function getTotalLocked(utxoSet) {
  let total = 0;
  for (const utxo of utxoSet.values()) {
    if (utxo.locked) {
      total += utxo.amount;
    }
  }
  return total;
}

function getTotalCoins(utxoSet) {
  let total = 0;
  for (const utxo of utxoSet.values()) {
    total += utxo.amount;
  }
  return total;
}

module.exports = {
  utxoKey,
  applyTransactionToUtxo,
  buildUtxoSet,
  getUtxosForAddress,
  getBalance,
  getStakesByAddress,
  getTotalLocked,
  getTotalCoins
};
