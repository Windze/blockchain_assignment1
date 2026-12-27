const fs = require("node:fs");
const path = require("node:path");
const { generateKeys, publicKeyToAddress } = require("../crypto/rsa");
const { getBalance } = require("../pos/utxo");

function ensureDirectory(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

class Wallet {
  constructor(filePath) {
    this.filePath = filePath;
    this.accounts = [];
    this.load();
  }

  load() {
    ensureDirectory(this.filePath);
    if (!fs.existsSync(this.filePath)) {
      this.accounts = [];
      this.save();
      return;
    }
    const raw = fs.readFileSync(this.filePath, "utf8");
    const parsed = JSON.parse(raw);
    this.accounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
  }

  save() {
    ensureDirectory(this.filePath);
    const data = JSON.stringify({ accounts: this.accounts }, null, 2);
    const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, data, "utf8");
    fs.renameSync(tempPath, this.filePath);
  }

  createAccount(name) {
    const cleanName = String(name).trim();
    if (!cleanName) {
      throw new Error("Account name cannot be empty");
    }
    const { publicKey, privateKey } = generateKeys();
    const account = {
      name: cleanName,
      address: publicKeyToAddress(publicKey),
      publicKey,
      privateKey
    };
    this.accounts.push(account);
    this.save();
    return account;
  }

  getAccounts() {
    this.load();
    return this.accounts;
  }

  findByAddress(address) {
    this.load();
    return this.accounts.find((account) => account.address === address) || null;
  }

  findByName(name) {
    this.load();
    const target = String(name).trim().toLowerCase();
    return this.accounts.find((account) => account.name.toLowerCase() === target) || null;
  }

  getAccountBalance(utxoSet, address) {
    return getBalance(utxoSet, address);
  }
}

module.exports = { Wallet };
