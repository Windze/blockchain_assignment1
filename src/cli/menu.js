const { verifyMerkleProof } = require("../blockchain/merkle");

const AUTHOR_NAME = "Abay";
const INTERFACE_MODE = "handmade";

function createLineReader(rl) {
  const queue = [];
  const waiters = [];
  let closed = false;

  rl.on("line", (line) => {
    if (waiters.length > 0) {
      const waiter = waiters.shift();
      waiter(line);
    } else {
      queue.push(line);
    }
  });

  rl.on("close", () => {
    closed = true;
    while (waiters.length > 0) {
      const waiter = waiters.shift();
      waiter(null);
    }
  });

  return (question) => {
    process.stdout.write(question);
    if (queue.length > 0) {
      return Promise.resolve(queue.shift());
    }
    if (closed) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      waiters.push(resolve);
    });
  };
}

function printMenu(minerName) {
  console.log("");
  console.log("=== My Blockchain ===");
  console.log("");
  console.log(`Miner: ${minerName}`);
  console.log(`Author: ${AUTHOR_NAME}`);
  console.log(`Interface: ${INTERFACE_MODE}`);
  console.log("");
  console.log("1. Add a record");
  console.log("2. Show waiting records");
  console.log("3. Mine");
  console.log("4. Verify");
  console.log("5. Show blocks and block details");
  console.log("6. Check a record with a Merkle proof");
  console.log("0. Exit");
}

function printBlock(block) {
  console.log(`--- Block #${block.header.index} ---`);
  console.log(`Time:          ${block.header.timestamp}`);
  console.log(`Miner:         ${block.header.miner}`);
  console.log(`Previous Hash: ${block.header.previousHash}`);
  console.log(`Merkle Root:   ${block.header.merkleRoot}`);
  console.log(`Nonce:         ${block.header.nonce}`);
  console.log(`Block Hash:    ${block.hash}`);
  console.log(`Records (${block.records.length}):`);
  block.records.forEach((record, index) => {
    console.log(`  [${index}] ${record}`);
  });
}

async function handleChoice(choice, client, ask) {
  if (choice === "1") {
    const record = await ask("Enter record (e.g. Alice -> Bob: 30): ");
    if (record === null) {
      return false;
    }
    try {
      const saved = client.addRecord(record);
      console.log(`Added waiting record: ${saved}`);
    } catch (error) {
      console.log(`Error: ${error.message}`);
    }
    return true;
  }

  if (choice === "2") {
    const pending = client.getPendingRecords();
    if (pending.length === 0) {
      console.log("No waiting records.");
    } else {
      console.log(`Waiting records (${pending.length}):`);
      pending.forEach((record, index) => {
        console.log(`  [${index}] ${record}`);
      });
    }
    return true;
  }

  if (choice === "3") {
    const block = client.mine();
    console.log("Block mined successfully:");
    console.log(`Block number: ${block.header.index}`);
    console.log(`Records:      ${block.records.length}`);
    console.log(`Merkle root:  ${block.header.merkleRoot}`);
    console.log(`Nonce:        ${block.header.nonce}`);
    console.log(`Block hash:   ${block.hash}`);
    return true;
  }

  if (choice === "4") {
    const result = client.verify();
    if (result.valid) {
      console.log("Blockchain is valid");
    } else {
      console.log(`Invalid blockchain at block #${result.blockIndex}: ${result.reason}`);
    }
    return true;
  }

  if (choice === "5") {
    const blocks = client.getBlocks();
    blocks.forEach((block) => {
      printBlock(block);
    });
    return true;
  }

  if (choice === "6") {
    const blocks = client.getBlocks();
    const blockInput = await ask(`Enter block number (0-${blocks.length - 1}): `);
    if (blockInput === null) {
      return false;
    }
    const blockIndex = Number.parseInt(blockInput.trim(), 10);
    const selectedBlock = blocks.find((item) => item.header.index === blockIndex);

    if (!selectedBlock) {
      console.log("Invalid block number.");
      return true;
    }

    console.log(`Records in block #${blockIndex}:`);
    selectedBlock.records.forEach((record, index) => {
      console.log(`  [${index}] ${record}`);
    });

    const recordInput = await ask(`Enter record index (0-${selectedBlock.records.length - 1}): `);
    if (recordInput === null) {
      return false;
    }
    const recordIndex = Number.parseInt(recordInput.trim(), 10);

    try {
      const result = client.createProof(blockIndex, recordIndex);
      const overrideText = await ask("Press Enter to verify this record, or type custom text to test: ");
      if (overrideText === null) {
        return false;
      }
      const candidate = overrideText.length > 0 ? overrideText : result.record;
      const isValid = verifyMerkleProof(candidate, result.proof, result.savedRoot);

      console.log(`Block #${result.blockIndex} | Record [${result.recordIndex}]: ${candidate}`);
      console.log(`Saved Merkle root: ${result.savedRoot}`);
      console.log(`Proof steps (${result.proof.length}):`);
      result.proof.forEach((step, idx) => {
        console.log(`  ${idx + 1}. ${step.position}: ${step.hash}`);
      });
      console.log(isValid ? "Merkle proof is valid" : "Merkle proof is invalid");
    } catch (error) {
      console.log(`Error: ${error.message}`);
    }
    return true;
  }

  if (choice === "0") {
    console.log("Goodbye.");
    return false;
  }

  console.log("Unknown option. Please choose 0-6.");
  return true;
}

async function runMenu(client, ask) {
  let running = true;

  while (running) {
    printMenu(client.minerName);
    const answer = await ask("Select an option: ");
    if (answer === null) {
      break;
    }
    running = await handleChoice(answer.trim(), client, ask);
  }
}

module.exports = { createLineReader, runMenu };
