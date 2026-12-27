const path = require("node:path");
const readline = require("node:readline");
const { createLineReader } = require("./cli/menu");
const { Wallet } = require("./wallet/wallet");
const { PosBlockchainClient } = require("./pos/blockchain");
const { runPosMenu } = require("./cli/posMenu");

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  const ask = createLineReader(rl);

  try {
    const chainArg = process.argv[2];
    const walletArg = process.argv[3];
    const validatorArg = (process.argv[4] || "Victor").trim();

    const chainPath = chainArg
      ? path.resolve(process.cwd(), chainArg)
      : path.resolve(__dirname, "..", "data", "pos_blockchain.json");

    const walletPath = walletArg
      ? path.resolve(process.cwd(), walletArg)
      : path.resolve(__dirname, "..", "wallets", "wallet.json");

    const wallet = new Wallet(walletPath);
    const client = new PosBlockchainClient(chainPath, wallet, validatorArg);
    await runPosMenu(client, ask);
  } finally {
    rl.close();
  }
}

main();
