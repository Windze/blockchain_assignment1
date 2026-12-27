const { sha256 } = require("../hash/sha256");

function selectValidator(previousHash, blockIndex, stakesMap) {
  const validators = Array.from(stakesMap.entries())
    .filter(([, stake]) => stake > 0)
    .sort(([addrA], [addrB]) => (addrA < addrB ? -1 : addrA > addrB ? 1 : 0));

  if (validators.length === 0) {
    throw new Error("No validators with locked stake available");
  }

  const totalStake = validators.reduce((sum, [, stake]) => sum + BigInt(stake), 0n);
  const seed = BigInt("0x" + sha256(`${previousHash}${blockIndex}`));
  const ticket = seed % totalStake;

  let running = 0n;
  for (const [address, stake] of validators) {
    running += BigInt(stake);
    if (running > ticket) {
      return {
        address,
        stake,
        ticket: ticket.toString(),
        totalStake: Number(totalStake)
      };
    }
  }

  const last = validators[validators.length - 1];
  return {
    address: last[0],
    stake: last[1],
    ticket: ticket.toString(),
    totalStake: Number(totalStake)
  };
}

module.exports = { selectValidator };
