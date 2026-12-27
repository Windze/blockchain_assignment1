const test = require("node:test");
const assert = require("node:assert/strict");
const { generateKeys } = require("../src/crypto/rsa");
const { sign, verify } = require("../src/crypto/signature");

test("verifies valid signature and rejects changed message or wrong key", () => {
  const alice = generateKeys();
  const bob = generateKeys();
  const message = "Alice -> Bob: 30";

  const signature = sign(message, alice.privateKey);

  assert.equal(verify(message, signature, alice.publicKey), true);
  assert.equal(verify("Alice -> Bob: 31", signature, alice.publicKey), false);
  assert.equal(verify(message, signature, bob.publicKey), false);
  assert.equal(verify(message, "not-hex", alice.publicKey), false);
});
