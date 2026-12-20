const test = require("node:test");
const assert = require("node:assert/strict");
const { sha256, countDifferentBits } = require("../src/hash/sha256");

test("matches official SHA-256 test vectors", () => {
  assert.equal(
    sha256(""),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  );
  assert.equal(
    sha256("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
  assert.equal(
    sha256("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
  );
  assert.equal(
    sha256("abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu"),
    "cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1"
  );
});

test("matches SHA-256 vector for one million 'a' characters", () => {
  assert.equal(
    sha256("a".repeat(1000000)),
    "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
  );
});

test("accepts bytes and is deterministic", () => {
  const bytes = new Uint8Array([0x61, 0x62, 0x63]);
  const expected = sha256("abc");
  assert.equal(sha256(bytes), expected);
  assert.equal(sha256([0x61, 0x62, 0x63]), expected);
  assert.equal(sha256("hello"), sha256("hello"));
});

test("demonstrates avalanche effect on one-character change", () => {
  const h1 = sha256("Alice -> Bob: 30");
  const h2 = sha256("Alice -> Bob: 31");
  const changedBits = countDifferentBits(h1, h2);
  assert.ok(changedBits > 90 && changedBits < 166, `Unexpected bit difference: ${changedBits}`);
});
