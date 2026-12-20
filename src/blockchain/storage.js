const fs = require("node:fs");
const path = require("node:path");
const { createGenesisBlock } = require("./block");

function ensureDirectory(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function saveChainState(filePath, state) {
  ensureDirectory(filePath);
  const content = JSON.stringify(state, null, 2);
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, content, "utf8");
  fs.renameSync(tempPath, filePath);
}

function loadChainState(filePath) {
  ensureDirectory(filePath);
  if (!fs.existsSync(filePath)) {
    const initialState = {
      blocks: [createGenesisBlock()],
      pending: []
    };
    saveChainState(filePath, initialState);
    return initialState;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

module.exports = {
  loadChainState,
  saveChainState
};
