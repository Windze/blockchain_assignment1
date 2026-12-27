const { shortAddress } = require("../crypto/rsa");

const AUTHOR_NAME = "Abay";

function formatOwner(address, directory) {
  const name = directory && directory[address] ? directory[address] : "Unknown";
  return `${name} (${shortAddress(address)})`;
}

function printMenu(client) {
  const walletAccounts = client.wallet.getAccounts();
  const names = walletAccounts.map((a) => a.name).join(", ") || "none";
  console.log("");
  console.log("=== My Blockchain (PoS) ===");
  console.log("");
  console.log(`Author: ${AUTHOR_NAME}`);
  console.log(`Chain file: ${client.filePath}`);
  console.log(`Wallet file: ${client.wallet.filePath}`);
  console.log(`Accounts in wallet: ${walletAccounts.length} (${names})`);
  console.log("");
  console.log("1. Create an account (+100 faucet)");
  console.log("2. Show accounts and balances");
  console.log("3. Send coins");
  console.log("4. Stake coins");
  console.log("5. Unstake coins");
  console.log("6. Show waiting transactions");
  console.log("7. Create block (PoS)");
  console.log("8. Verify blockchain");
  console.log("9. Show blocks and block details (Explorer)");
  console.log("10. Search transaction by ID");
  console.log("11. Show transactions of one account");
  console.log("0. Exit");
}

function printTransaction(tx, directory, prefix = "") {
  console.log(`${prefix}TX ${tx.id} [${tx.type}]`);
  console.log(`${prefix}  Time:    ${tx.timestamp}`);
  console.log(`${prefix}  Note:    ${tx.note || "-"}`);
  console.log(`${prefix}  Inputs:  ${tx.inputs.length === 0 ? "none" : tx.inputs.length}`);
  tx.inputs.forEach((input, idx) => {
    const sigShort = input.signature ? `${input.signature.slice(0, 12)}...` : "none";
    console.log(`${prefix}    [${idx}] ${input.txId.slice(0, 12)}...:${input.outputIndex} (sig: ${sigShort})`);
  });
  console.log(`${prefix}  Outputs: ${tx.outputs.length}`);
  tx.outputs.forEach((output, idx) => {
    const lockTag = output.locked ? " [LOCKED]" : "";
    console.log(`${prefix}    [${idx}] ${formatOwner(output.address, directory)} -> ${output.amount}${lockTag}`);
  });
}

function printBlockDetails(block, directory) {
  console.log(`=== Block #${block.header.index} ===`);
  console.log(`Time:          ${block.header.timestamp}`);
  console.log(`Hash:          ${block.hash}`);
  console.log(`Previous Hash: ${block.header.previousHash}`);
  console.log(`Merkle Root:   ${block.header.merkleRoot}`);
  console.log(`Validator:     ${formatOwner(block.header.validator, directory)}`);
  console.log(`Signature:     ${block.header.signature ? `${block.header.signature.slice(0, 24)}...` : "(genesis - none)"}`);
  console.log(`Transactions (${block.transactions.length}):`);
  block.transactions.forEach((tx) => {
    printTransaction(tx, directory, "  ");
  });
}

async function handleChoice(choice, client, ask) {
  if (choice === "1") {
    const name = await ask("Enter account name: ");
    if (name === null) return false;
    try {
      const { account, faucetTx } = client.createAccount(name);
      console.log(`Created account ${account.name} (${shortAddress(account.address)})`);
      console.log(`Added faucet transaction (+100 coins): ${faucetTx.id}`);
    } catch (error) {
      console.log(`Rejected: ${error.message}`);
    }
    return true;
  }

  if (choice === "2") {
    const accounts = client.getAccountsOverview();
    console.log(`Accounts (${accounts.length}):`);
    accounts.forEach((account, index) => {
      const keyTag = account.inWallet ? "key in wallet" : "view only";
      console.log(
        `  [${index}] ${account.name} (${account.short}) | available: ${account.available} | locked: ${account.locked} | total: ${account.total} | ${keyTag}`
      );
    });
    return true;
  }

  if (choice === "3") {
    const sender = await ask("Sender name or address: ");
    if (sender === null) return false;
    const receiver = await ask("Receiver name or address: ");
    if (receiver === null) return false;
    const amountRaw = await ask("Amount: ");
    if (amountRaw === null) return false;
    const note = await ask("Note: ");
    if (note === null) return false;

    const amount = Number(amountRaw.trim());
    try {
      const tx = client.sendCoins(sender, receiver, amount, note);
      console.log(`Transaction added to waiting list: ${tx.id}`);
    } catch (error) {
      console.log(`Rejected: ${error.message}`);
    }
    return true;
  }

  if (choice === "4") {
    const accountName = await ask("Account name or address: ");
    if (accountName === null) return false;
    const amountRaw = await ask("Amount to stake: ");
    if (amountRaw === null) return false;
    const note = await ask("Note: ");
    if (note === null) return false;

    const amount = Number(amountRaw.trim());
    try {
      const tx = client.stakeCoins(accountName, amount, note || "stake");
      console.log(`Stake transaction added to waiting list: ${tx.id}`);
    } catch (error) {
      console.log(`Rejected: ${error.message}`);
    }
    return true;
  }

  if (choice === "5") {
    const accountName = await ask("Account name or address: ");
    if (accountName === null) return false;
    const amountRaw = await ask("Amount to unstake: ");
    if (amountRaw === null) return false;
    const note = await ask("Note: ");
    if (note === null) return false;

    const amount = Number(amountRaw.trim());
    try {
      const tx = client.unstakeCoins(accountName, amount, note || "unstake");
      console.log(`Unstake transaction added to waiting list: ${tx.id}`);
    } catch (error) {
      console.log(`Rejected: ${error.message}`);
    }
    return true;
  }

  if (choice === "6") {
    const { pending, directory } = client.getPendingTransactions();
    if (pending.length === 0) {
      console.log("No waiting transactions.");
    } else {
      console.log(`Waiting transactions (${pending.length}):`);
      pending.forEach((tx) => {
        printTransaction(tx, directory, "  ");
      });
    }
    return true;
  }

  if (choice === "7") {
    try {
      const result = client.createBlock();
      if (!result.created) {
        console.log(result.reason);
        console.log(`Ticket: ${result.chosen.ticket} / Total stake: ${result.chosen.totalStake}`);
        return true;
      }
      console.log("Block created successfully:");
      console.log(`Block number: ${result.block.header.index}`);
      console.log(`Validator:    ${result.chosen.label} (ticket ${result.chosen.ticket} / ${result.chosen.totalStake})`);
      console.log(`Transactions: ${result.block.transactions.length}`);
      console.log(`Merkle root:  ${result.block.header.merkleRoot}`);
      console.log(`Block hash:   ${result.block.hash}`);
    } catch (error) {
      console.log(`Error: ${error.message}`);
    }
    return true;
  }

  if (choice === "8") {
    const result = client.verify();
    if (result.valid) {
      console.log(
        `Blockchain is valid (${result.blockCount} blocks, ${result.accountsCount} created accounts, ${result.totalCoins} total coins)`
      );
    } else {
      console.log(`Block ${result.blockIndex}: ${result.reason}`);
    }
    return true;
  }

  if (choice === "9") {
    const { blocks, directory } = client.getBlocks();
    console.log(`Blocks (${blocks.length}):`);
    blocks.forEach((block) => {
      console.log(
        `  #${block.header.index} | validator: ${formatOwner(block.header.validator, directory)} | txs: ${block.transactions.length} | hash: ${block.hash.slice(0, 14)}...`
      );
    });
    const pick = await ask(`Enter block number to inspect (0-${blocks.length - 1}): `);
    if (pick === null) return false;
    const blockIndex = Number.parseInt(pick.trim(), 10);
    const block = blocks.find((b) => b.header.index === blockIndex);
    if (!block) {
      console.log("Invalid block number.");
      return true;
    }
    printBlockDetails(block, directory);
    return true;
  }

  if (choice === "10") {
    const txId = await ask("Enter transaction ID (or prefix): ");
    if (txId === null) return false;
    const found = client.findTransactionById(txId);
    if (!found) {
      console.log("Transaction not found.");
      return true;
    }
    console.log(`Status: ${found.status}`);
    console.log(`Block:  ${found.blockIndex === null ? "waiting" : `#${found.blockIndex}`}`);
    printTransaction(found.transaction, found.directory, "");
    return true;
  }

  if (choice === "11") {
    const identifier = await ask("Enter account name or address: ");
    if (identifier === null) return false;
    try {
      const result = client.getTransactionsForAccount(identifier);
      console.log(`Transactions for ${result.label} (${result.transactions.length}):`);
      result.transactions.forEach((entry) => {
        const where = entry.blockIndex === null ? "waiting" : `block #${entry.blockIndex}`;
        console.log(`  [${entry.status} | ${where}]`);
        printTransaction(entry.transaction, result.directory, "    ");
      });
    } catch (error) {
      console.log(`Error: ${error.message}`);
    }
    return true;
  }

  if (choice === "0") {
    console.log("Goodbye.");
    return false;
  }

  console.log("Unknown option. Please choose 0-11.");
  return true;
}

async function runPosMenu(client, ask) {
  let running = true;
  while (running) {
    printMenu(client);
    const answer = await ask("Select an option: ");
    if (answer === null) {
      break;
    }
    running = await handleChoice(answer.trim(), client, ask);
  }
}

module.exports = { runPosMenu };
