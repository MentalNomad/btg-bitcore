 'use strict';

const bitcore = require('@bitpay-labs/bitcore-lib-btg');

const BufferUtil = bitcore.util.buffer;
const Hash = bitcore.crypto.Hash;
const $ = bitcore.util.preconditions;

/**
 * A factory to build Bitcoin protocol messages.
 * @param {Object=} options
 * @param {Network=} options.network
 * @param {Function=} options.Block - A block constructor
 * @param {Function=} options.BlockHeader - A block header constructor
 * @param {Function=} options.MerkleBlock - A merkle block constructor
 * @param {Function=} options.Transaction - A transaction constructor
 * @constructor
 */
function Messages(options) {
  this.builder = Messages.builder(options);

  // map message constructors by name
  for(var key in this.builder.commandsMap) {
    var name = this.builder.commandsMap[key];
    this[name] = this.builder.commands[key];
  }

  if (!options) {
    options = {};
  }
  this.network = options.network || bitcore.Networks.defaultNetwork;
}

Messages.MINIMUM_LENGTH = 24;
Messages.MAX_FRAME_LENGTH = 10_000_000;
Messages.PAYLOAD_START = 16;
Messages.Message = require('./message');
Messages.builder = require('./builder');

/**
 * @param {Buffers} dataBuffer
 */
Messages.prototype.parseBuffer = function(dataBuffer) {
  while (dataBuffer.length >= Messages.MINIMUM_LENGTH) {
    if (!this._discardUntilNextMessage(dataBuffer) || dataBuffer.length < Messages.MINIMUM_LENGTH) {
      return;
    }
    const header = dataBuffer.slice(0, Messages.MINIMUM_LENGTH);
    const messageLength = Messages.MINIMUM_LENGTH + header.readUInt32LE(Messages.PAYLOAD_START);
    if (messageLength > Messages.MAX_FRAME_LENGTH) {
      throw new Error('BTG P2P frame exceeds receive limit');
    }
    if (dataBuffer.length < messageLength) {
      return;
    }

    const payload = dataBuffer.slice(Messages.MINIMUM_LENGTH, messageLength);
    dataBuffer.skip(messageLength);
    const checksum = header.subarray(20, 24);
    if (BufferUtil.equals(Hash.sha256sha256(payload).subarray(0, 4), checksum)) {
      const command = header.subarray(4, 16).toString('ascii').replace(/\0+$/, '');
      return this._buildFromBuffer(command, payload);
    }
  }
};

Messages.prototype._discardUntilNextMessage = function(dataBuffer) {
  $.checkArgument(dataBuffer);
  $.checkState(this.network, 'network must be set');
  const magic = this.network.networkMagic;
  const offset = dataBuffer.indexOf(magic);
  if (offset < 0) {
    // Keep a possible incomplete magic prefix for the next read.
    dataBuffer.skip(Math.max(0, dataBuffer.length - magic.length + 1));
    return false;
  }
  dataBuffer.skip(offset);
  return true;
};

Messages.prototype._buildFromBuffer = function(command, payload) {
  if (!this.builder.commands[command]) {
    throw new Error('Unsupported message command: ' + command);
  }
  return this.builder.commands[command].fromBuffer(payload);
};

Messages.prototype.add = function(key, name, Command) {
  this.builder.add(key, Command);
  this[name] = this.builder.commands[key];
};

module.exports = Messages;
