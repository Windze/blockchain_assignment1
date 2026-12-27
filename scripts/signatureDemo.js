const { generateKeys } = require("../src/crypto/rsa");
const { sign, verify } = require("../src/crypto/signature");

const alice = generateKeys();
const bob = generateKeys();

const message = "Alice pays Bob 30 coins";
const tamperedMessage = "Alice pays Bob 300 coins";
const signature = sign(message, alice.privateKey);

console.log(`Message:           ${message}`);
console.log(`Signature (short): ${signature.slice(0, 24)}...${signature.slice(-12)}`);
console.log(`1. Valid signature:     ${verify(message, signature, alice.publicKey)}`);
console.log(`2. Changed message:     ${verify(tamperedMessage, signature, alice.publicKey)}`);
console.log(`3. Wrong public key:    ${verify(message, signature, bob.publicKey)}`);
