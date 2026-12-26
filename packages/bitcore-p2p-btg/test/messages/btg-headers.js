'use strict';

const fs = require('fs');
const path = require('path');
require('chai').should();
const bitcore = require('@bitpay-labs/bitcore-lib-btg');
const Messages = require('../../lib/messages');

describe('Bitcoin Gold P2P headers', function() {
  it('identifies a filtered Testnet3 block using the selected network', function() {
    const filename = path.join(__dirname, '..', 'data', 'btg-history', 'testnet-v3-height-14300.hex');
    const header = Buffer.from(fs.readFileSync(filename, 'utf8').trim(), 'hex');
    // One transaction, one root hash, one flag byte with no matches.
    const payload = Buffer.concat([
      header, Buffer.from('0100000001', 'hex'), header.subarray(36, 68), Buffer.from([1, 0])
    ]);
    const messages = new Messages({ network: bitcore.Networks.testnet3 });
    const message = messages.MerkleBlock.fromBuffer(payload);
    message.merkleBlock.header.hash.should.equal('0004171c096c6a77949455d57399f2c9eeadec83bbe4307cf7db00b2369da39a');
    message.getPayload().should.deep.equal(payload);
  });

  it('parses, identifies, and reserializes an extended post-Equihash-transition header', function() {
    const headerHex = fs.readFileSync(
      path.join(__dirname, '..', 'data', 'btg-history', 'mainnet-536200.hex'), 'utf8'
    ).trim();
    const writer = new bitcore.encoding.BufferWriter();
    writer.writeVarintNum(1);
    writer.write(Buffer.from(headerHex, 'hex'));
    writer.writeUInt8(0);
    const payload = writer.toBuffer();

    const messages = new Messages({ network: bitcore.Networks.mainnet });
    const parsed = messages.Headers.fromBuffer(payload);

    parsed.headers.should.have.length(1);
    parsed.headers[0].height.should.equal(536200);
    parsed.headers[0].network.alias.should.equal('mainnet');
    parsed.headers[0].hash.should.equal('00000008d7bf917fd958facc068bbe1ddae65a03f67b463adada2ee1cb9ea16f');
    parsed.getPayload().should.deep.equal(payload);
  });
});
