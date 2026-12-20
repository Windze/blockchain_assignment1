const { sha256, countDifferentBits } = require("../src/hash/sha256");

const firstInput = process.argv[2] || "Alice -> Bob: 30";
const secondInput = process.argv[3] || "Alice -> Bob: 31";

const firstHash = sha256(firstInput);
const secondHash = sha256(secondInput);
const changedBits = countDifferentBits(firstHash, secondHash);
const percent = ((changedBits / 256) * 100).toFixed(2);

console.log(`Input 1: ${firstInput}`);
console.log(`Hash 1:  ${firstHash}`);
console.log(`Input 2: ${secondInput}`);
console.log(`Hash 2:  ${secondHash}`);
console.log(`Changed bits: ${changedBits} / 256 (${percent}%)`);
