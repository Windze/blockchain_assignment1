# Blockchain Technologies 1 — Assignment 1

Console blockchain implementation in pure Node.js with zero external libraries. Includes a custom SHA-256 implementation, Merkle tree with proof verification, block storage in a shared JSON file, simple Proof of Work mining, and full chain verification.

## Requirements

- Node.js 18 or newer

## Project Structure

```
.
├── package.json
├── README.md
├── PROMPTS.md
├── scripts/
│   └── avalanche.js
├── src/
│   ├── main.js
│   ├── hash/
│   │   └── sha256.js
│   ├── blockchain/
│   │   ├── merkle.js
│   │   ├── block.js
│   │   ├── storage.js
│   │   └── blockchain.js
│   └── cli/
│       └── menu.js
└── tests/
    ├── sha256.test.js
    ├── merkle.test.js
    └── blockchain.test.js
```

- Hash function: `src/hash/sha256.js` (separate from blockchain code; imported by `merkle.js` and `block.js`).
- Merkle tree and proofs: `src/blockchain/merkle.js`.
- Blocks and Proof of Work mining: `src/blockchain/block.js`.
- Shared file persistence: `src/blockchain/storage.js`.
- Chain operations and verification: `src/blockchain/blockchain.js`.
- Console menu client: `src/cli/menu.js` and `src/main.js`.

## How to Run

Start the first client in one terminal window:

```bash
node src/main.js Miner1 data/blockchain.json
```

Start a second client in another terminal window using the same shared file:

```bash
node src/main.js Miner2 data/blockchain.json
```

If you omit the file path, both clients default to `data/blockchain.json`. If you omit the miner name, the client asks for it at startup. Before every command, the client reloads the shared file from disk.

## Running Tests and Avalanche Demo

```bash
npm test
npm run avalanche
```

You can also pass two custom inputs to the avalanche script:

```bash
node scripts/avalanche.js "Alice -> Bob: 30" "Alice -> Bob: 31"
```

## Hash Algorithm

This project uses SHA-256 implemented from scratch in `src/hash/sha256.js`:

- UTF-8 / byte array input conversion.
- Standard message padding (`0x80`, zero bytes, 64-bit big-endian bit length).
- 64-word message schedule with right rotations and shifts.
- 64 compression rounds using `Ch`, `Maj`, `Σ0`, `Σ1`, and the standard round constants.
- 256-bit digest output as a 64-character lowercase hexadecimal string.
- Verified against official FIPS 180-4 test vectors (empty string, `"abc"`, 448-bit string, 896-bit string, and one million `'a'` characters).

## Known Limitations

- Difficulty prefix is fixed to `"00"`, so blocks can be mined in milliseconds and re-mining historical blocks on one machine is trivial.
- No peer-to-peer networking, longest-chain consensus, or fork resolution.
- Transactions are plain text strings without digital signatures, wallets, or balance validation.
- Shared JSON file storage uses temporary-file rename writes rather than OS-level file locking for simultaneous writes at the exact same millisecond.
- Author name in the CLI header is configured as a constant (`AUTHOR_NAME`) in `src/cli/menu.js`.
