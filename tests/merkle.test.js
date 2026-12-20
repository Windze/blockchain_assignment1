const test = require("node:test");
const assert = require("node:assert/strict");
const { sha256 } = require("../src/hash/sha256");
const {
  buildMerkleTree,
  getMerkleRoot,
  getMerkleProof,
  verifyMerkleProof
} = require("../src/blockchain/merkle");

test("handles empty and single record lists", () => {
  assert.equal(getMerkleRoot([]), sha256(""));
  assert.equal(getMerkleRoot(["Genesis Block"]), sha256("Genesis Block"));
  assert.deepEqual(getMerkleProof(["only"], 0), []);
  assert.equal(verifyMerkleProof("only", [], getMerkleRoot(["only"])), true);
});

test("computes expected root for even and odd record counts", () => {
  const even = ["a", "b", "c", "d"];
  const h = even.map((x) => sha256(x));
  const expectedEven = sha256(sha256(h[0] + h[1]) + sha256(h[2] + h[3]));
  assert.equal(getMerkleRoot(even), expectedEven);

  const odd = ["a", "b", "c"];
  const oh = odd.map((x) => sha256(x));
  const expectedOdd = sha256(sha256(oh[0] + oh[1]) + sha256(oh[2] + oh[2]));
  assert.equal(getMerkleRoot(odd), expectedOdd);
  assert.equal(buildMerkleTree(odd).length, 3);
});

test("verifies Merkle proof for every record and rejects tampering", () => {
  const records = [
    "Reward -> Miner1: 50",
    "Alice -> Bob: 30",
    "Bob -> Carol: 12",
    "Carol -> Alice: 7",
    "Alice -> Carol: 3"
  ];
  const root = getMerkleRoot(records);

  for (let i = 0; i < records.length; i++) {
    const proof = getMerkleProof(records, i);
    assert.equal(verifyMerkleProof(records[i], proof, root), true);
    assert.equal(verifyMerkleProof(`${records[i]}!`, proof, root), false);
    assert.equal(verifyMerkleProof(records[i], proof, sha256("wrong")), false);
  }

  assert.throws(() => getMerkleProof(records, -1), RangeError);
  assert.throws(() => getMerkleProof(records, records.length), RangeError);
});
