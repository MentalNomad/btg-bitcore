'use strict';

const assert = require('node:assert/strict');
const {bech32m} = require('bech32');
const {Address, Script} = require('..');

// Core v0.21.3-beta decodescript, with isolated main/test/regtest datadirs.
const program = '751e76e8199196d454941c45d1b3a323f1433bd6';
const witnessScript = '0014' + program;
const legacyScript = '76a914' + program + '88ac';
const vectors = [
  ['mainnet', 'btg1qw508d6qejxtdg4y5r3zarvary0c5xw7k6w057a', 'GUXByHDZLvU4DnVH9imSFckt3HEQ5cFgE5'],
  ['testnet', 'tbtg1qw508d6qejxtdg4y5r3zarvary0c5xw7kduvadh', 'mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r'],
  ['regtest', 'btgrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kpr4nav', 'mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r']
];

describe('BTG Core address vectors', function() {
  for (const [network, witness, legacy] of vectors) {
    it(`round-trips witness and legacy output scripts on ${network}`, function() {
      for (const [script, expected] of [[witnessScript, witness], [legacyScript, legacy]]) {
        assert.equal(Script.fromHex(script).toAddress(network).toString(), expected);
        const address = Address.fromString(expected, network);
        assert.equal(Script.fromAddress(address).toHex(), script);
      }
    });

    it(`rejects other networks' witness HRPs on ${network}`, function() {
      for (const [other, address] of vectors) {
        assert.equal(Address.isValid(address, network), network === other);
      }
      assert.equal(Address.isValid('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', network), false);
    });
  }

  it('rejects text masquerading as raw Base58 payload bytes and Unicode lookalikes', function() {
    assert.equal(Address.isValid('&' + '1'.repeat(20), 'mainnet'), false);
    assert.equal(Address.isValid('Ｇ' + vectors[0][2].slice(1), 'mainnet'), false);
  });

  it('rejects a witness-v0 program with the Bech32m checksum', function() {
    const encoded = bech32m.encode('btg', [0, ...bech32m.toWords(Buffer.from(program, 'hex'))]);
    assert.equal(Address.isValid(encoded, 'mainnet'), false);
  });
});
