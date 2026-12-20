'use strict';

var fs = require('fs');
var path = require('path');
var should = require('chai').should();
var bitcore = require('../..');

var BlockHeader = bitcore.BlockHeader;
var fixtureDirectory = path.join(__dirname, '..', 'data', 'btg-history');
var manifest = require('../data/btg-history/header-manifest.json');

function fixture(entry) {
  return fs.readFileSync(path.join(fixtureDirectory, entry.file), 'utf8').trim();
}

function networkFor(entry) {
  return entry.network === 'mainnet' ? 'mainnet' : 'testnet';
}

describe('Bitcoin Gold BlockHeader', function() {
  manifest.headers.forEach(function(entry) {
    it('round-trips and hashes independently sourced ' + entry.network + ' height ' + entry.height, function() {
      var source = fixture(entry);
      var header = BlockHeader.fromString(source, {
        height: entry.height,
        network: networkFor(entry)
      });

      header.height.should.equal(entry.height);
      header.hash.should.equal(entry.block_hash);
      header.toString().should.equal(source);
      header.toObject().nonce.should.match(/^[0-9a-f]{64}$/);
      header.validProofOfWork().should.equal(true);
    });
  });

  it('uses the corrected header network even after reading the block ID', function() {
    const entry = manifest.headers.find(item => item.network === 'testnet-v3' && item.height === 14300);
    const block = bitcore.Block.fromBuffer(Buffer.from(fixture(entry) + '00', 'hex'));
    block.id.should.not.equal(entry.block_hash);
    block.header.setNetwork('testnet3');
    block.id.should.equal(entry.block_hash);
    block.hash.should.equal(block.header.id);
  });

  it('uses the legacy hash projection below the BTG fork while retaining the extended wire header', function() {
    var entry = manifest.headers.find(function(item) {
      return item.network === 'mainnet' && item.height === 491406;
    });
    var extended = BlockHeader.fromString(fixture(entry), {
      height: entry.height,
      network: 'mainnet'
    });
    var legacy = BlockHeader.fromLegacyBuffer(extended.toBuffer(true), {
      height: entry.height,
      network: 'mainnet'
    });

    extended.toBuffer().length.should.equal(141);
    extended.wireHeight.should.equal(0);
    extended.toBuffer(true).length.should.equal(80);
    legacy.hash.should.equal(entry.block_hash);
    legacy.nonce.length.should.equal(32);
  });

  it('retains the full 256-bit nonce without JavaScript number truncation', function() {
    var entry = manifest.headers.find(function(item) {
      return item.network === 'mainnet' && item.height === 536200;
    });
    var header = BlockHeader.fromString(fixture(entry)).setNetwork('mainnet');
    var nonce = header.toObject().nonce;

    nonce.should.be.a('string');
    nonce.length.should.equal(64);
    Buffer.from(nonce, 'hex').equals(Buffer.alloc(32)).should.equal(false);
  });

  it('covers both BTG Equihash solution eras', function() {
    var oldEntry = manifest.headers.find(function(item) {
      return item.network === 'mainnet' && item.height === 536199;
    });
    var newEntry = manifest.headers.find(function(item) {
      return item.network === 'mainnet' && item.height === 536200;
    });

    BlockHeader.fromString(fixture(oldEntry)).solution.length.should.equal(1344);
    BlockHeader.fromString(fixture(newEntry)).solution.length.should.equal(100);
  });

  it('rejects truncated, oversized, non-canonical, and trailing header data', function() {
    var entry = manifest.headers.find(function(item) {
      return item.network === 'mainnet' && item.height === 491406;
    });
    var source = Buffer.from(fixture(entry), 'hex');
    var fixed = source.slice(0, 140);

    (function() { BlockHeader.fromBuffer(source.slice(0, 139)); }).should.throw('Truncated BTG extended header');
    (function() {
      BlockHeader.fromBuffer(Buffer.concat([fixed, Buffer.from('fd4105', 'hex'), Buffer.alloc(1345)]));
    }).should.throw('BTG solution exceeds 1344 bytes');
    (function() {
      BlockHeader.fromBuffer(Buffer.concat([fixed, Buffer.from('fd0000', 'hex')]));
    }).should.throw('Non-canonical BTG solution length');
    (function() {
      BlockHeader.fromBuffer(Buffer.concat([source, Buffer.from([0])]));
    }).should.throw('Unexpected trailing bytes after BTG header');
  });

  it('rejects an unknown network instead of silently hashing as mainnet', function() {
    var entry = manifest.headers[0];
    var header = BlockHeader.fromString(fixture(entry));
    (function() { header.setNetwork('not-a-btg-network'); }).should.throw('Unknown BTG network');
  });

  it('round-trips object fields including the network and full nonce', function() {
    var entry = manifest.headers.find(function(item) {
      return item.network === 'testnet-v3' && item.height === 14300;
    });
    var original = BlockHeader.fromString(fixture(entry)).setNetwork('testnet');
    var restored = BlockHeader.fromObject(original.toObject());

    restored.hash.should.equal(entry.block_hash);
    restored.toString().should.equal(original.toString());
  });
});
