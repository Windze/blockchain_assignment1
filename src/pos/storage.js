const fs = require("node:fs");
const path = require("node:path");
const { createPosGenesisBlock } = require("./block");

function ensureDirectory(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function savePosState(filePath, state) {
  ensureDirectory(filePath);
  const content = JSON.stringify(state, null, 2);
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, content, "utf8");
  fs.renameSync(tempPath, filePath);
}

function loadPosState(filePath, wallet, startingValidatorName = "Victor") {
  ensureDirectory(filePath);
  if (!fs.existsSync(filePath)) {
    let validatorAccount = wallet.findByName(startingValidatorName);
    if (!validatorAccount) {
      validatorAccount = wallet.createAccount(startingValidatorName);
    }
    const initialState = {
      blocks: [createPosGenesisBlock(validatorAccount.address)],
      pending: [],
      directory: {
        [validatorAccount.address]: validatorAccount.name
      }
    };
    savePosState(filePath, initialState);
    return initialState;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  if (!parsed.directory || typeof parsed.directory !== "object") {
    parsed.directory = {};
  }
  return parsed;
}

module.exports = {
  loadPosState,
  savePosState
};
