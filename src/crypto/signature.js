const { sha256 } = require("../hash/sha256");
const { modPow } = require("./rsa");

function hashToBigInt(message) {
  return BigInt("0x" + sha256(String(message)));
}

function sign(message, privateKey) {
  const n = BigInt("0x" + privateKey.n);
  const d = BigInt("0x" + privateKey.d);
  const h = hashToBigInt(message) % n;
  return modPow(h, d, n).toString(16);
}

function verify(message, signature, publicKey) {
  if (typeof signature !== "string" || !/^[0-9a-f]+$/i.test(signature)) {
    return false;
  }
  const n = BigInt("0x" + publicKey.n);
  const e = BigInt("0x" + publicKey.e);
  const sig = BigInt("0x" + signature);
  if (sig < 0n || sig >= n) {
    return false;
  }
  const h = hashToBigInt(message) % n;
  return modPow(sig, e, n) === h;
}

module.exports = {
  hashToBigInt,
  sign,
  verify
};
