# Blockchain Technologies 1 — Assignment 2

Console Proof of Stake blockchain in pure Node.js with zero external or cryptographic libraries. Builds directly on Assignment 1 by importing its custom SHA-256 hash function and Merkle tree without rewriting them.

> **Warning:** This is a learning project only. The keys are small and the code has not been audited. Never use it for real data or real money.
> Known limitations: textbook RSA without OAEP/PSS padding, `Math.random()` instead of a CSPRNG, no peer-to-peer networking or fork resolution, and temp-file rename writes instead of OS-level file locking.

## Requirements

- Node.js 18 or newer

## Project Structure

```
.
├── package.json
├── README.md
├── PROMPTS.md
├── scripts/
│   ├── avalanche.js
│   ├── signatureDemo.js
│   ├── posExperiment.js
│   └── attacksDemo.js
├── src/
│   ├── main.js
│   ├── posMain.js
│   ├── hash/
│   │   └── sha256.js
│   ├── blockchain/
│   │   ├── merkle.js
│   │   ├── block.js
│   │   ├── storage.js
│   │   └── blockchain.js
│   ├── crypto/
│   │   ├── rsa.js
│   │   └── signature.js
│   ├── wallet/
│   │   └── wallet.js
│   ├── pos/
│   │   ├── utxo.js
│   │   ├── transaction.js
│   │   ├── validator.js
│   │   ├── block.js
│   │   ├── storage.js
│   │   └── blockchain.js
│   └── cli/
│       ├── menu.js
│       └── posMenu.js
└── tests/
    ├── sha256.test.js
    ├── merkle.test.js
    ├── blockchain.test.js
    ├── rsa.test.js
    ├── signature.test.js
    ├── transactions.test.js
    └── pos.test.js
```

## Reused Assignment 1 Libraries

- `src/hash/sha256.js` — custom SHA-256 implementation, imported by `signature.js`, `transaction.js`, `validator.js`, and `pos/block.js`.
- `src/blockchain/merkle.js` — Merkle tree and Merkle proof implementation, imported by `pos/block.js` for transaction Merkle roots.

Assignment 1 (Proof of Work mining) remains preserved on branch `assignment-1`.

## How to Run (Assignment 2)

Start Client 1 (creates `data/pos_blockchain.json` with starting validator `Victor` holding 50 locked coins and saves private keys in `wallets/wallet.json`):

```bash
node src/posMain.js data/pos_blockchain.json wallets/wallet.json
```

Start Client 2 in a second window using the same blockchain file (and either the same wallet or a separate wallet file):

```bash
node src/posMain.js data/pos_blockchain.json wallets/wallet.json
```

Using a separate wallet file on Client 2 demonstrates that a client without the chosen validator's private key reports whose turn it is instead of creating the block.

To run Assignment 1 (PoW):

```bash
npm run start:a1
```

## Tests and Demo Scripts

```bash
npm test
npm run demo:signature
npm run demo:experiment
npm run demo:attacks
npm run avalanche
```

## Asymmetric Algorithm and Signature Notes

- Algorithm: RSA implemented from scratch using `BigInt` in `src/crypto/rsa.js` (modulus `n >= 512` bits, default 514 bits).
- Includes custom modular exponentiation (`modPow`), Euclidean algorithm (`gcd`), Extended Euclidean algorithm (`modInverse`), and Miller-Rabin primality test (`isProbablePrime`).
- Digital signatures in `src/crypto/signature.js` import `sha256` and `modPow` directly and compute `h mod n` before signing/verifying.
- Why `h mod n` is weaker when `n < h`: if the RSA modulus is smaller than the hash output (such as a 64-bit modulus with a 256-bit hash), many different hash values collapse to the same remainder modulo `n`, increasing the chance of collisions and forged signatures. With 514-bit keys, `n > 2^256`, so the full SHA-256 digest fits without truncation.
- Wallet files containing private keys (`wallets/`, `*.wallet.json`) and chain files (`data/*.json`) are excluded via `.gitignore`.
