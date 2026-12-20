const path = require("node:path");
const readline = require("node:readline");
const { BlockchainClient } = require("./blockchain/blockchain");
const { createLineReader, runMenu } = require("./cli/menu");

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  const ask = createLineReader(rl);

  try {
    let minerName = (process.argv[2] || "").trim();
    if (!minerName) {
      const answer = await ask("Enter miner name: ");
      minerName = answer ? answer.trim() : "";
    }
    if (!minerName) {
      minerName = "Miner1";
    }

    const fileArg = process.argv[3];
    const filePath = fileArg
      ? path.resolve(process.cwd(), fileArg)
      : path.resolve(__dirname, "..", "data", "blockchain.json");

    console.log(`Using shared blockchain file: ${filePath}`);
    const client = new BlockchainClient(filePath, minerName);
    await runMenu(client, ask);
  } finally {
    rl.close();
  }
}

main();
