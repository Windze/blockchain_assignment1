const test = require("node:test");
const assert = require("node:assert/strict");
const {
  modPow,
  gcd,
  modInverse,
  bitLength,
  isProbablePrime,
  generateKeys,
  encrypt,
  decrypt,
  publicKeyToAddress,
  addressToPublicKey,
  shortAddress
} = require("../src/crypto/rsa");

test("matches textbook RSA small example", () => {
  const pub = { e: (17n).toString(16), n: (3233n).toString(16) };
  const priv = { d: (2753n).toString(16), n: (3233n).toString(16) };

  assert.equal(gcd(61n - 1n, 53n - 1n), 4n);
  assert.equal(modInverse(17n, 3120n), 2753n);
  assert.equal(modPow(65n, 17n, 3233n), 2790n);
  assert.equal(encrypt(65n, pub), 2790n);
  assert.equal(decrypt(2790n, priv), 65n);
});

test("Miller-Rabin detects primes and composites", () => {
  assert.equal(isProbablePrime(2n), true);
  assert.equal(isProbablePrime(61n), true);
  assert.equal(isProbablePrime(104729n), true);
  assert.equal(isProbablePrime(1n), false);
  assert.equal(isProbablePrime(561n), false);
  assert.equal(isProbablePrime(3233n), false);
});

test("generates distinct >=512-bit RSA key pairs and encrypts long text", () => {
  const pair1 = generateKeys();
  const pair2 = generateKeys();

  assert.ok(bitLength(BigInt("0x" + pair1.publicKey.n)) >= 512);
  assert.notEqual(pair1.publicKey.n, pair2.publicKey.n);

  const message = "RSA implemented from scratch with BigInt modular exponentiation, Euclidean algorithm, and Miller-Rabin primality testing across multiple blocks!";
  const ciphertext = encrypt(message, pair1.publicKey);
  assert.ok(ciphertext.blocks.length >= 2);
  assert.equal(decrypt(ciphertext, pair1.privateKey), message);
  assert.notEqual(decrypt(ciphertext, pair2.privateKey), message);

  const address = publicKeyToAddress(pair1.publicKey);
  assert.deepEqual(addressToPublicKey(address), pair1.publicKey);
  assert.match(shortAddress(address), /^[0-9a-f]{4}\.\.\.[0-9a-f]{4}$/);
});
