'use strict';

var expect = require('chai').expect;
var should = require('chai').should();
var bitcore = require('..');
var networks = bitcore.Networks;

describe('Networks', function() {

  var customnet;

  it('should contain all Networks', function() {
    should.exist(networks.livenet);
    should.exist(networks.testnet);
    should.exist(networks.defaultNetwork);
  });

  it('should not replace testnet network with regtest', function() {
    const beforeEnable = networks.testnet;
    networks.enableRegtest();
    networks.testnet.should.deep.equal(beforeEnable);

    networks.disableRegtest();
    networks.testnet.should.deep.equal(beforeEnable);
  });

  it('will get network based on string "regtest" value', function() {
    var network = networks.get('regtest');
    network.should.equal(networks.regtest);
  });

  it('should be able to define a custom Network', function() {
    var custom = {
      name: 'customnet',
      alias: 'mynet',
      pubkeyhash: 0x10,
      privatekey: 0x90,
      scripthash: 0x08,
      xpubkey: 0x0278b20e,
      xprivkey: 0x0278ade4,
      networkMagic: 0xe7beb4d4,
      port: 20001,
      dnsSeeds: [
        'localhost',
        'mynet.localhost'
      ]
    };
    networks.add(custom);
    customnet = networks.get('customnet');
    for (var key in custom) {
      if (key !== 'networkMagic') {
        customnet[key].should.equal(custom[key]);
      } else {
        var expected = Buffer.from('e7beb4d4', 'hex');
        customnet[key].should.deep.equal(expected);
      }
    }
  });

  it('can remove a custom network', function() {
    networks.remove(customnet);
    var net = networks.get('customnet');
    should.equal(net, undefined);
  });

  it('should not set a network map for an undefined value', function() {
    var custom = {
      name: 'somenet',
      pubkeyhash: 0x13,
      privatekey: 0x93,
      scripthash: 0x11,
      xpubkey: 0x0278b20f,
      xprivkey: 0x0278ade5,
      networkMagic: 0xe7beb4d5,
      port: 20008,
      dnsSeeds: [
        'somenet.localhost'
      ]
    };
    networks.add(custom);
    var network = networks.get(undefined);
    should.not.exist(network);
    var somenet = networks.get('somenet');
    should.exist(somenet);
    somenet.name.should.equal('somenet');
  });

  it('can remove a custom network by name', function() {
    var net = networks.get('somenet');
    should.exist(net);
    networks.remove('somenet');
    net = networks.get('somenet');
    should.equal(net, undefined);
  });

  var constants = ['name', 'alias', 'pubkeyhash', 'scripthash', 'xpubkey', 'xprivkey'];

  constants.forEach(function(key){
    it('should have constant '+key+' for livenet and testnet', function(){
      networks.testnet.hasOwnProperty(key).should.equal(true);
      networks.livenet.hasOwnProperty(key).should.equal(true);
    });
  });

  it('tests only for the specified key', function() {
    expect(networks.get(0x6f, 'pubkeyhash')).to.equal(networks.testnet);
    expect(networks.get(0x6f, 'privatekey')).to.equal(undefined);
  });

  it('can test for multiple keys', function() {
    expect(networks.get(0x6f, ['pubkeyhash', 'scripthash'])).to.equal(networks.testnet);
    expect(networks.get(0xc4, ['pubkeyhash', 'scripthash'])).to.equal(networks.testnet);
    expect(networks.get(0x6f, ['privatekey', 'port'])).to.equal(undefined);
  });

  it('converts to string using the "name" property', function() {
    networks.livenet.toString().should.equal('livenet');
  });

  it('network object should be immutable', function() {
    expect(networks.testnet.name).to.equal('testnet')
    var fn = function() { networks.testnet.name = 'livenet' }
    expect(fn).to.throw(TypeError)
  });

  // Bitcoin Gold Core 21.3 src/chainparams.cpp, rather than Bitcoin's testnet variants.
  for (const [name, magic, port] of [
    ['mainnet', 'e1476d44', 8338],
    ['testnet3', 'e2486e45', 18338],
    ['regtest', 'fabfb5da', 18444]
  ]) {
    it(`pins BTG ${name} network identity`, function() {
      const network = networks.get(name);
      expect(network.networkMagic.toString('hex')).to.equal(magic);
      expect(network.port).to.equal(port);
    });
  }

  it('treats testnet and testnet3 as aliases and does not select Bitcoin signet', function() {
    expect(networks.get('testnet')).to.equal(networks.get('testnet3'));
    expect(networks.get('signet')).to.equal(undefined);
  });

  it('defines notarynet parameters and derives magic from CompactSize challenge framing', function() {
    const before = networks.testnet;
    const notarynet = networks.get('notarynet');
    expect(notarynet.networkMagic.toString('hex')).to.equal('54d26fbd');
    expect(notarynet.port).to.equal(38438);
    expect(notarynet.dnsSeeds).to.deep.equal([]);
    expect(notarynet.pubkeyhash).to.equal(111);
    expect(notarynet.scripthash).to.equal(196);
    expect(notarynet.privatekey).to.equal(239);
    expect(notarynet.bech32prefix).to.equal('tnbtg');
    expect(notarynet.xpubkey).to.equal(0x043587cf);
    expect(notarynet.xprivkey).to.equal(0x04358394);
    expect(notarynet.forkHeight).to.equal(1);
    expect(notarynet.equihashForkHeight).to.equal(1);
    expect(notarynet.challengeHash).to.equal('c859b857f45f24c6d4bf1d79993edd4a15877ee272d6dc0f93b479b4bd6fd254');
    const custom = networks.createNotarynet('51aa');
    expect(custom.networkMagic.toString('hex')).not.to.equal(notarynet.networkMagic.toString('hex'));
    const longScript = Buffer.alloc(253);
    const challenge = Buffer.concat([Buffer.from([0xfd, 0xfd, 0x00]), longScript]);
    const first = require('crypto').createHash('sha256').update(challenge).digest();
    const framedMagic = require('crypto').createHash('sha256').update(first).digest().subarray(0, 4).toString('hex');
    expect(networks.createNotarynet(longScript.toString('hex')).networkMagic.toString('hex')).to.equal(framedMagic);
    expect(() => networks.createNotarynet('')).to.throw('1 to 10000 bytes');
    expect(() => networks.createNotarynet('00'.repeat(10001))).to.throw('1 to 10000 bytes');
    expect(networks.testnet).to.equal(before);
    expect(networks.testnet.networkMagic.toString('hex')).to.equal('e2486e45');
  });

});
