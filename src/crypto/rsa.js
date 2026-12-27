const SMALL_PRIMES = [
  2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n, 43n, 47n,
  53n, 59n, 61n, 67n, 71n, 73n, 79n, 83n, 89n, 97n, 101n, 103n, 107n, 109n,
  113n, 127n, 131n, 137n, 139n, 149n, 151n, 157n, 163n, 167n, 173n, 179n,
  181n, 191n, 193n, 197n, 199n, 211n, 223n, 227n, 229n, 233n, 239n, 241n,
  251n
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function modPow(base, exponent, modulus) {
  if (modulus <= 0n) {
    throw new RangeError("Modulus must be positive");
  }
  if (modulus === 1n) {
    return 0n;
  }
  let result = 1n;
  let b = ((base % modulus) + modulus) % modulus;
  let e = exponent;

  while (e > 0n) {
    if ((e & 1n) === 1n) {
      result = (result * b) % modulus;
    }
    e >>= 1n;
    b = (b * b) % modulus;
  }

  return result;
}

function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const temp = x % y;
    x = y;
    y = temp;
  }
  return x;
}

function extendedGcd(a, b) {
  let oldR = a;
  let r = b;
  let oldS = 1n;
  let s = 0n;
  let oldT = 0n;
  let t = 1n;

  while (r !== 0n) {
    const quotient = oldR / r;
    const nextR = oldR - quotient * r;
    oldR = r;
    r = nextR;

    const nextS = oldS - quotient * s;
    oldS = s;
    s = nextS;

    const nextT = oldT - quotient * t;
    oldT = t;
    t = nextT;
  }

  return { g: oldR, x: oldS, y: oldT };
}

function modInverse(a, m) {
  const { g, x } = extendedGcd(a, m);
  if (g !== 1n) {
    throw new Error("Modular inverse does not exist");
  }
  return ((x % m) + m) % m;
}

function bitLength(n) {
  if (n <= 0n) {
    return 0;
  }
  return n.toString(2).length;
}

function randomBigIntBits(bits) {
  const byteCount = Math.ceil(bits / 8);
  let value = 0n;
  for (let i = 0; i < byteCount; i++) {
    const byte = Math.floor(Math.random() * 256);
    value = (value << 8n) | BigInt(byte);
  }
  const extraBits = byteCount * 8 - bits;
  if (extraBits > 0) {
    value >>= BigInt(extraBits);
  }
  value |= 1n << BigInt(bits - 1);
  return value;
}

function randomRange(min, max) {
  const span = max - min + 1n;
  const bits = bitLength(span);
  let candidate;
  do {
    candidate = randomBigIntBits(bits);
    const mask = (1n << BigInt(bits)) - 1n;
    candidate = candidate & mask;
    if (Math.random() < 0.5) {
      candidate &= (1n << BigInt(bits - 1)) - 1n;
    }
  } while (candidate >= span);
  return min + candidate;
}

function isProbablePrime(n, rounds = 20) {
  if (n < 2n) {
    return false;
  }
  for (const p of SMALL_PRIMES) {
    if (n === p) {
      return true;
    }
    if (n % p === 0n) {
      return false;
    }
  }

  let d = n - 1n;
  let s = 0n;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s += 1n;
  }

  for (let i = 0; i < rounds; i++) {
    const a = randomRange(2n, n - 2n);
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) {
      continue;
    }
    let composite = true;
    for (let r = 1n; r < s; r++) {
      x = modPow(x, 2n, n);
      if (x === n - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) {
      return false;
    }
  }

  return true;
}

function generatePrime(bits) {
  let candidate = randomBigIntBits(bits) | 1n;
  const maxVal = (1n << BigInt(bits)) - 1n;
  while (!isProbablePrime(candidate)) {
    candidate += 2n;
    if (candidate > maxVal) {
      candidate = randomBigIntBits(bits) | 1n;
    }
  }
  return candidate;
}

function generateKeys(bits = 514) {
  if (bits < 512) {
    throw new RangeError("RSA modulus must be at least 512 bits");
  }
  const halfBits = Math.ceil(bits / 2);
  const minModulus = 1n << 511n;
  const e = 65537n;

  while (true) {
    const p = generatePrime(halfBits);
    let q = generatePrime(halfBits);
    while (q === p) {
      q = generatePrime(halfBits);
    }

    const n = p * q;
    if (n < minModulus) {
      continue;
    }

    const phi = (p - 1n) * (q - 1n);
    if (gcd(e, phi) !== 1n) {
      continue;
    }

    const d = modInverse(e, phi);
    return {
      publicKey: { e: e.toString(16), n: n.toString(16) },
      privateKey: { d: d.toString(16), n: n.toString(16) }
    };
  }
}

function bytesToBigInt(bytes) {
  let result = 0n;
  for (let i = 0; i < bytes.length; i++) {
    result = (result << 8n) | BigInt(bytes[i]);
  }
  return result;
}

function bigIntToBytes(value, length) {
  const bytes = new Uint8Array(length);
  let v = value;
  for (let i = length - 1; i >= 0; i--) {
    bytes[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return bytes;
}

function encrypt(message, publicKey) {
  const e = BigInt("0x" + publicKey.e);
  const n = BigInt("0x" + publicKey.n);

  if (typeof message === "bigint") {
    if (message < 0n || message >= n) {
      throw new RangeError("Integer message must satisfy 0 <= message < n");
    }
    return modPow(message, e, n);
  }

  const bytes = encoder.encode(String(message));
  const chunkSize = Math.max(1, Math.floor((bitLength(n) - 1) / 8));
  const blocks = [];

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.subarray(offset, offset + chunkSize);
    const m = bytesToBigInt(slice);
    blocks.push(modPow(m, e, n).toString(16));
  }

  return {
    chunkSize,
    byteLength: bytes.length,
    blocks
  };
}

function decrypt(ciphertext, privateKey) {
  const d = BigInt("0x" + privateKey.d);
  const n = BigInt("0x" + privateKey.n);

  if (typeof ciphertext === "bigint") {
    return modPow(ciphertext, d, n);
  }

  const { chunkSize, byteLength, blocks } = ciphertext;
  const output = new Uint8Array(byteLength);
  let offset = 0;

  for (let i = 0; i < blocks.length; i++) {
    const c = BigInt("0x" + blocks[i]);
    const m = modPow(c, d, n);
    const remaining = byteLength - offset;
    const len = i === blocks.length - 1 ? remaining : chunkSize;
    const chunkBytes = bigIntToBytes(m, len);
    output.set(chunkBytes, offset);
    offset += len;
  }

  return decoder.decode(output);
}

function publicKeyToAddress(publicKey) {
  return `${publicKey.e}:${publicKey.n}`;
}

function addressToPublicKey(address) {
  if (typeof address !== "string") {
    throw new Error("Invalid address");
  }
  const parts = address.split(":");
  if (parts.length !== 2 || !/^[0-9a-f]+$/i.test(parts[0]) || !/^[0-9a-f]+$/i.test(parts[1])) {
    throw new Error("Invalid public key address format");
  }
  return { e: parts[0], n: parts[1] };
}

function shortAddress(address) {
  if (!address || typeof address !== "string") {
    return "";
  }
  const parts = address.split(":");
  const body = parts.length === 2 ? parts[1] : address;
  if (body.length <= 10) {
    return body;
  }
  return `${body.slice(0, 4)}...${body.slice(-4)}`;
}

module.exports = {
  modPow,
  gcd,
  modInverse,
  bitLength,
  isProbablePrime,
  generatePrime,
  generateKeys,
  encrypt,
  decrypt,
  publicKeyToAddress,
  addressToPublicKey,
  shortAddress
};
