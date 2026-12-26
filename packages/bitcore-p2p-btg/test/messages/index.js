'use strict';

const chai = require('chai');
const Buffers = require('../../lib/buffers');
const P2P = require('../../');
const bitcore = require('@bitpay-labs/bitcore-lib-btg');
const Data = require('../data/messages'); // todo merge with commandData
const commandData = require('../data/messages.json');
const wire = require('../wire-fixtures');

const should = chai.should();
const Messages = P2P.Messages;
const messages = new Messages();

function getPayloadBuffer(messageBuffer) {
  return Buffer.from(messageBuffer.slice(48), 'hex');
}

describe('Messages', function() {

  var buildMessage = function(hex) {
    var m = new Buffers();
    m.push(Buffer.from(hex, 'hex'));
    return m;
  };

  describe('@constructor', function() {
    it('sets properties correctly', function() {
      var network = bitcore.Networks.defaultNetwork;
      var messages = new Messages({
        network: network,
        Block: bitcore.Block,
        Transaction: bitcore.Transaction
      });
      should.exist(messages.builder.commands);
      should.exist(messages.builder.constructors);
      messages.builder.constructors.Block.should.equal(bitcore.Block);
      messages.builder.constructors.Transaction.should.equal(bitcore.Transaction);
      messages.network.should.deep.equal(network);
    });
    it('network should be unique for each set of messages', function() {
      var messages = new Messages({
        network: bitcore.Networks.livenet
      });
      var messages2 = new Messages({
        network: bitcore.Networks.testnet
      });
      messages.network.should.deep.equal(bitcore.Networks.livenet);
      messages2.network.should.deep.equal(bitcore.Networks.testnet);
      var message1 = messages.Version();
      message1.network.should.deep.equal(bitcore.Networks.livenet);
      var message2 = messages2.Version();
      message2.network.should.deep.equal(bitcore.Networks.testnet);
    });
  });

  describe('@constructor for all command messages', function() {
    var messages = new Messages();
    Object.keys(messages.builder.commandsMap).forEach(function(command) {
      var name = messages.builder.commandsMap[command];
      it('message.' + name, function(done) {
        should.exist(messages[name]);
        var message = messages[name]();
        should.exist(message);
        message.should.be.instanceof(messages[name]._constructor);
        done();
      });
    });
  });

  describe('#fromBuffer/#toBuffer round trip for all commands', function() {
    var messages = new Messages();
    Object.keys(messages.builder.commandsMap).forEach(function(command) {
      var name = messages.builder.commandsMap[command];
      it(name, function(done) {
        var expectedBuffer = wire.btgMessages[command] ||
          wire.reframeBitcoinStream(Buffer.from(commandData[command].message, 'hex'));
        var payloadBuffer = expectedBuffer.subarray(24);
        should.exist(messages[name]);
        var message = messages[name].fromBuffer(payloadBuffer);
        var outputBuffer = message.getPayload();
        outputBuffer.toString('hex').should.equal(payloadBuffer.toString('hex'));
        outputBuffer.should.deep.equal(payloadBuffer);
        message.toBuffer().should.deep.equal(expectedBuffer);
        done();
      });
    });
  });

  describe('Default Network', function() {
    var messages = new Messages();
    Object.keys(messages.builder.commandsMap).forEach(function(command) {
      var name = messages.builder.commandsMap[command];
      it(name, function() {
        var message = messages[name]();
        message.network.should.deep.equal(bitcore.Networks.defaultNetwork);
      });
    });

  });

  describe('messages.Version', function() {
    var messages = new Messages();
    it('advertises NODE_NETWORK and NODE_WITNESS by default', function() {
      messages.Version().services.toNumber().should.equal(9);
    });

    it('#fromBuffer works w/o fRelay arg', function() {
      var payloadBuffer = getPayloadBuffer(Data.version.messagenofrelay);
      var message = messages.Version.fromBuffer(payloadBuffer);
      message.relay.should.equal(true);
    });

    it('#relay setting works', function() {
      [true, false].forEach(function(relay) {
        var message = messages.Version({
          relay: relay
        });
        message.relay.should.equal(relay);
        var messageBuf = message.getPayload();
        var newMessage = messages.Version.fromBuffer(messageBuf);
        newMessage.relay.should.equal(relay);
      });
    });
  });

  describe('Inventory Helpers', function() {

    var messages = new Messages();

    var constructors = messages.builder.inventoryCommands;
    var fakeHash = 'e2dfb8afe1575bfacae1a0b4afc49af7ddda69285857267bae0e22be15f74a3a';

    it('uses witness inventory types for getdata requests only', function() {
      messages.GetData.forTransaction(fakeHash).inventory[0].type.should.equal(P2P.Inventory.TYPE.WITNESS_TX);
      messages.GetData.forBlock(fakeHash).inventory[0].type.should.equal(P2P.Inventory.TYPE.WITNESS_BLOCK);
      messages.Inventory.forTransaction(fakeHash).inventory[0].type.should.equal(P2P.Inventory.TYPE.TX);
      messages.Inventory.forBlock(fakeHash).inventory[0].type.should.equal(P2P.Inventory.TYPE.BLOCK);
    });

    describe('#forTransaction', function() {
      constructors.forEach(function(command) {
        var name = messages.builder.commandsMap[command];
        it(name, function() {
          should.exist(messages[name].forTransaction);
          var message = messages[name].forTransaction(fakeHash);
          should.exist(message);
          message.should.be.instanceof(messages[name]._constructor);
        });
      });
    });

    describe('#forBlock', function() {
      constructors.forEach(function(command) {
        var name = messages.builder.commandsMap[command];
        it(name, function() {
          var message = messages[name].forBlock(fakeHash);
          should.exist(message);
          message.should.be.instanceof(messages[name]._constructor);
        });
      });
    });

    describe('#forFilteredBlock', function() {
      constructors.forEach(function(command) {
        var name = messages.builder.commandsMap[command];
        it(name, function() {
          var message = messages[name].forFilteredBlock(fakeHash);
          should.exist(message);
          message.should.be.instanceof(messages[name]._constructor);
        });
      });
    });

  });

  describe('#parseBuffer', function() {
    it('fails with invalid command', function() {
      var invalidCommand = wire.frame('malicious').toString('hex');
      var fails = function() {
        var bufs = buildMessage(invalidCommand);
        messages.parseBuffer(bufs);
      };
      fails.should.throw('Unsupported message command: malicious');
    });

    it('ignores a correctly checksummed packet with BTC magic', function() {
      should.not.exist(messages.parseBuffer(buildMessage(commandData.ping.message)));
    });

    it('resynchronizes past junk and a split magic/header without dropping coalesced frames', function() {
      const data = new Buffers();
      const ping = wire.frame('ping', Buffer.from('0001020304050607', 'hex'));
      data.push(Buffer.concat([Buffer.alloc(32, 0xff), ping.subarray(0, 2)]));
      should.not.exist(messages.parseBuffer(data));
      data.length.should.equal(3);
      data.push(ping.subarray(2, 18));
      should.not.exist(messages.parseBuffer(data));
      data.push(Buffer.concat([ping.subarray(18), wire.frame('verack')]));
      messages.parseBuffer(data).nonce.toString('hex').should.equal('0001020304050607');
      messages.parseBuffer(data).command.should.equal('verack');
      data.length.should.equal(0);
    });

    it('discards a bad checksum and reads the next complete BTG frame', function() {
      const bad = wire.frame('ping', Buffer.alloc(8));
      bad[20] ^= 1;
      const data = new Buffers();
      data.push(Buffer.concat([bad, wire.frame('verack')]));
      messages.parseBuffer(data).command.should.equal('verack');
      data.length.should.equal(0);
    });

    it('rejects an oversized unsigned payload length before buffering its body', function() {
      for (const length of [Messages.MAX_FRAME_LENGTH, 0xffffffff]) {
        const header = wire.frame('ping');
        header.writeUInt32LE(length, 16);
        const data = new Buffers();
        data.push(header);
        (() => messages.parseBuffer(data)).should.throw('BTG P2P frame exceeds receive limit');
      }
    });

  });

  describe('#add', function() {
    it('should add a custom message', function() {
      var network = bitcore.Networks.defaultNetwork;
      var messages = new Messages({
        network: network,
        Block: bitcore.Block,
        Transaction: bitcore.Transaction
      });

      var CustomMessage = function(arg, options) {
        this.arg = arg;
      };

      messages.add('custom', 'Custom', CustomMessage);
      should.exist(messages.Custom);

      var message = messages.Custom('hello');
      message.arg.should.equal('hello');
    });
  });

});
