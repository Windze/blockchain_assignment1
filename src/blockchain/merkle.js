const { sha256 } = require("../hash/sha256");

function buildMerkleTree(records) {
  if (records.length === 0) {
    return [[sha256("")]];
  }

  const levels = [records.map((record) => sha256(String(record)))];

  while (levels[levels.length - 1].length > 1) {
    const current = levels[levels.length - 1];
    const next = [];

    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = i + 1 < current.length ? current[i + 1] : current[i];
      next.push(sha256(left + right));
    }

    levels.push(next);
  }

  return levels;
}

function getMerkleRoot(records) {
  const levels = buildMerkleTree(records);
  return levels[levels.length - 1][0];
}

function getMerkleProof(records, targetIndex) {
  if (targetIndex < 0 || targetIndex >= records.length) {
    throw new RangeError("Record index out of range");
  }

  const levels = buildMerkleTree(records);
  const proof = [];
  let index = targetIndex;

  for (let level = 0; level < levels.length - 1; level++) {
    const nodes = levels[level];
    const isRightNode = index % 2 === 1;
    const siblingIndex = isRightNode ? index - 1 : index + 1;
    const siblingHash = siblingIndex < nodes.length ? nodes[siblingIndex] : nodes[index];

    proof.push({
      position: isRightNode ? "left" : "right",
      hash: siblingHash
    });

    index = Math.floor(index / 2);
  }

  return proof;
}

function verifyMerkleProof(record, proof, expectedRoot) {
  let currentHash = sha256(String(record));

  for (const step of proof) {
    if (step.position === "left") {
      currentHash = sha256(step.hash + currentHash);
    } else if (step.position === "right") {
      currentHash = sha256(currentHash + step.hash);
    } else {
      return false;
    }
  }

  return currentHash === expectedRoot;
}

module.exports = {
  buildMerkleTree,
  getMerkleRoot,
  getMerkleProof,
  verifyMerkleProof
};
