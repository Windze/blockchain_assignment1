const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Wallet } = require("../src/wallet/wallet");
const { PosBlockchainClient } = require("../src/pos/blockchain");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pos-exp-"));
const chainPath = path.join(dir, "chain.json");
const walletPath = path.join(dir, "wallet.json");
const blocksToProduce = Number.parseInt(process.argv[2] || "100", 10);

try {
  const wallet = new Wallet(walletPath);
  const client = new PosBlockchainClient(chainPath, wallet, "Victor");

  client.createAccount("Alice");
  client.createAccount("Bob");
  client.createBlock();

  client.stakeCoins("Alice", 30, "Alice stake 30");
  client.stakeCoins("Bob", 20, "Bob stake 20");
  client.createBlock();

  const counts = {
    Victor: 0,
    Alice: 0,
    Bob: 0
  };

  for (let i = 0; i < blocksToProduce; i++) {
    const result = client.createBlock();
    if (!result.created) {
      throw new Error(result.reason);
    }
    const name = result.chosen.name;
    counts[name] = (counts[name] || 0) + 1;
  }

  const stakes = { Victor: 50, Alice: 30, Bob: 20 };
  const totalStake = 100;

  console.log(`Proof of Stake Experiment (${blocksToProduce} blocks after stakes 50 / 30 / 20)`);
  console.log("Validator | Stake | Stake Share | Blocks Won | Block Share | Diff");
  console.log("----------|-------|-------------|------------|-------------|-------");
  for (const name of ["Victor", "Alice", "Bob"]) {
    const stake = stakes[name];
    const stakeShare = (stake / totalStake) * 100;
    const won = counts[name];
    const blockShare = (won / blocksToProduce) * 100;
    const diff = blockShare - stakeShare;
    const signStr = diff >= 0 ? `+${diff.toFixed(1)}%` : `${diff.toFixed(1)}%`;
    console.log(
      `${name.padEnd(9)} | ${String(stake).padStart(5)} | ${stakeShare.toFixed(1).padStart(10)}% | ${String(won).padStart(10)} | ${blockShare.toFixed(1).padStart(10)}% | ${signStr}`
    );
  }

  const check = client.verify();
  console.log("");
  console.log(
    check.valid
      ? `Chain verification: VALID (${check.blockCount} blocks, ${check.accountsCount} created accounts, ${check.totalCoins} total coins)`
      : `Chain verification: INVALID at block ${check.blockIndex}: ${check.reason}`
  );
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
