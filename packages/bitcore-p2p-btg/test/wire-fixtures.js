'use strict';

const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAINNET_MAGIC = Buffer.from('e1476d44', 'hex');
const BLOCK_HASH = '00000008d7bf917fd958facc068bbe1ddae65a03f67b463adada2ee1cb9ea16f';
// Extracted from the independent height-ordered BTG archive (see btg-history/README.md).
const block = Buffer.from(fs.readFileSync(path.join(__dirname, 'data/btg-history/mainnet-536200.block.hex'), 'utf8').trim(), 'hex');
const header = Buffer.from(fs.readFileSync(path.join(__dirname, 'data/btg-history/mainnet-536200.hex'), 'utf8').trim(), 'hex');

function frame(command, payload = Buffer.alloc(0)) {
  const prefix = Buffer.alloc(24);
  MAINNET_MAGIC.copy(prefix);
  prefix.write(command, 4, 12, 'ascii');
  prefix.writeUInt32LE(payload.length, 16);
  const first = createHash('sha256').update(payload).digest();
  createHash('sha256').update(first).digest().copy(prefix, 20, 0, 4);
  return Buffer.concat([prefix, payload]);
}

function reframeBitcoinStream(bytes) {
  const output = Buffer.from(bytes);
  for (let offset = 0; offset < output.length;) {
    if (offset + 24 > output.length || output.subarray(offset, offset + 4).toString('hex') !== 'f9beb4d9') {
      throw new Error('Unexpected donor packet framing');
    }
    MAINNET_MAGIC.copy(output, offset);
    offset += 24 + output.readUInt32LE(offset + 16);
    if (offset > output.length) {
      throw new Error('Truncated donor packet');
    }
  }
  return output;
}

module.exports = {
  block,
  header,
  BLOCK_HASH,
  frame,
  reframeBitcoinStream,
  btgMessages: {
    block: frame('block', block),
    headers: frame('headers', Buffer.concat([Buffer.from([1]), header, Buffer.from([0])])),
    // BIP37, no matched leaves: 3 transactions, one hash (the root), one zero flag.
    merkleblock: frame('merkleblock', Buffer.concat([
      header, Buffer.from([3, 0, 0, 0, 1]), header.subarray(36, 68), Buffer.from([1, 0])
    ]))
  }
};
