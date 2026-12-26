'use strict';

var _ = require('lodash');
var Networks = require('../networks');
var BN = require('../crypto/bn');
var BufferUtil = require('../util/buffer');
var BufferReader = require('../encoding/bufferreader');
var BufferWriter = require('../encoding/bufferwriter');
var Hash = require('../crypto/hash');
var $ = require('../util/preconditions');

var GENESIS_BITS = 0x1d00ffff;
var MAX_SOLUTION_SIZE = 1344;

function ensureBytes(br, length, label) {
  $.checkState(br.buf && br.pos + length <= br.buf.length, 'Truncated BTG ' + label);
}

function readCompactSize(br) {
  ensureBytes(br, 1, 'solution length');
  var first = br.readUInt8();
  if (first < 0xfd) {
    return first;
  }
  if (first === 0xfd) {
    ensureBytes(br, 2, 'solution length');
    var shortValue = br.readUInt16LE();
    $.checkState(shortValue >= 0xfd, 'Non-canonical BTG solution length');
    return shortValue;
  }
  if (first === 0xfe) {
    ensureBytes(br, 4, 'solution length');
    var longValue = br.readUInt32LE();
    $.checkState(longValue > 0xffff, 'Non-canonical BTG solution length');
    return longValue;
  }
  throw new Error('BTG solution length exceeds the supported bound');
}

function readFixed(br, length, label) {
  ensureBytes(br, length, label);
  return br.read(length);
}

function parseHashField(value, label) {
  if (_.isString(value)) {
    $.checkState(/^[0-9a-fA-F]{64}$/.test(value), label + ' must be 32-byte hex');
    return BufferUtil.reverse(Buffer.from(value, 'hex'));
  }
  $.checkState(BufferUtil.isBuffer(value) && value.length === 32, label + ' must be 32 bytes');
  return Buffer.from(value);
}

function parseNonce(value) {
  if (_.isString(value)) {
    $.checkState(/^[0-9a-fA-F]{64}$/.test(value), 'nonce must be 32-byte hex');
    return BufferUtil.reverse(Buffer.from(value, 'hex'));
  }
  if (_.isNumber(value)) {
    $.checkState(value >= 0 && value <= 0xffffffff, 'legacy nonce must fit uint32');
    var nonce = Buffer.alloc(32);
    nonce.writeUInt32LE(value, 0);
    return nonce;
  }
  $.checkState(BufferUtil.isBuffer(value) && value.length === 32, 'nonce must be 32 bytes');
  return Buffer.from(value);
}

function parseReserved(value) {
  if (value == null) {
    return Buffer.alloc(28);
  }
  if (_.isString(value)) {
    $.checkState(/^[0-9a-fA-F]{56}$/.test(value), 'reserved must be 28-byte hex');
    return BufferUtil.reverse(Buffer.from(value, 'hex'));
  }
  $.checkState(BufferUtil.isBuffer(value) && value.length === 28, 'reserved must be 28 bytes');
  return Buffer.from(value);
}

function parseSolution(value) {
  var solution = value == null ? Buffer.alloc(0) : (_.isString(value) ? Buffer.from(value, 'hex') : Buffer.from(value));
  $.checkState(solution.length <= MAX_SOLUTION_SIZE, 'BTG solution exceeds 1344 bytes');
  return solution;
}

/**
 * Bitcoin Gold P2P headers always use the extended wire representation. The
 * block id is nevertheless computed from the reconstructed legacy 80-byte
 * header below the network's BTG fork height.
 */
var BlockHeader = function BlockHeader(arg, options) {
  if (!(this instanceof BlockHeader)) {
    return new BlockHeader(arg, options);
  }
  var info = BlockHeader._from(arg, options);
  this.version = info.version;
  this.prevHash = info.prevHash;
  this.merkleRoot = info.merkleRoot;
  this.height = info.height;
  this.wireHeight = info.wireHeight;
  this.reserved = info.reserved;
  this.time = info.time;
  this.timestamp = info.time;
  this.bits = info.bits;
  this.nonce = info.nonce;
  this.solution = info.solution;
  this.network = Networks.get(info.network) || info.network || Networks.defaultNetwork;

  if (info.hash) {
    $.checkState(this.hash === info.hash, 'Argument object hash property does not match block hash.');
  }
  return this;
};

BlockHeader._from = function _from(arg, options) {
  if (BufferUtil.isBuffer(arg)) {
    return BlockHeader._fromBufferReader(BufferReader(arg), options);
  }
  if (_.isObject(arg)) {
    return BlockHeader._fromObject(arg);
  }
  throw new TypeError('Unrecognized argument for BlockHeader');
};

BlockHeader._fromObject = function _fromObject(data) {
  $.checkArgument(data, 'data is required');
  return {
    hash: data.hash,
    version: data.version,
    prevHash: parseHashField(data.prevHash, 'prevHash'),
    merkleRoot: parseHashField(data.merkleRoot, 'merkleRoot'),
    height: data.height,
    wireHeight: data.wireHeight == null ? data.height : data.wireHeight,
    reserved: parseReserved(data.reserved),
    time: data.time,
    bits: data.bits,
    nonce: parseNonce(data.nonce),
    solution: parseSolution(data.solution),
    network: data.network
  };
};

BlockHeader.fromObject = function fromObject(obj) {
  if (obj instanceof BlockHeader) {
    return obj;
  }
  return new BlockHeader(BlockHeader._fromObject(obj));
};

BlockHeader.fromRawBlock = function fromRawBlock(data, options) {
  if (!BufferUtil.isBuffer(data)) {
    data = Buffer.from(data, 'binary');
  }
  var br = BufferReader(data);
  br.pos = BlockHeader.Constants.START_OF_HEADER;
  return new BlockHeader(BlockHeader._fromBufferReader(br, options));
};

BlockHeader.fromBuffer = function fromBuffer(buf, options) {
  var br = BufferReader(buf);
  var header = new BlockHeader(BlockHeader._fromBufferReader(br, options));
  $.checkState(br.finished(), 'Unexpected trailing bytes after BTG header');
  return header;
};

BlockHeader.fromLegacyBuffer = function fromLegacyBuffer(buf, options) {
  options = Object.assign({}, options, { legacy: true });
  return BlockHeader.fromBuffer(buf, options);
};

BlockHeader.fromString = function fromString(str, options) {
  return BlockHeader.fromBuffer(Buffer.from(str, 'hex'), options);
};

BlockHeader._fromBufferReader = function _fromBufferReader(br, options) {
  options = options || {};
  if (options.legacy) {
    ensureBytes(br, 80, 'legacy header');
    var legacyNonce = Buffer.alloc(32);
    var legacyInfo = {
      version: br.readInt32LE(),
      prevHash: readFixed(br, 32, 'previous hash'),
      merkleRoot: readFixed(br, 32, 'merkle root'),
      height: options.height,
      wireHeight: 0,
      reserved: Buffer.alloc(28),
      time: br.readUInt32LE(),
      bits: br.readUInt32LE(),
      nonce: legacyNonce,
      solution: Buffer.alloc(0),
      network: options.network
    };
    legacyInfo.nonce.writeUInt32LE(br.readUInt32LE(), 0);
    $.checkState(_.isNumber(legacyInfo.height), 'height is required for a legacy BTG header');
    return legacyInfo;
  }

  ensureBytes(br, 140, 'extended header');
  var version = br.readInt32LE();
  var prevHash = readFixed(br, 32, 'previous hash');
  var merkleRoot = readFixed(br, 32, 'merkle root');
  var wireHeight = br.readUInt32LE();
  var info = {
    version: version,
    prevHash: prevHash,
    merkleRoot: merkleRoot,
    height: options.height == null ? wireHeight : options.height,
    wireHeight: wireHeight,
    reserved: readFixed(br, 28, 'reserved field'),
    time: br.readUInt32LE(),
    bits: br.readUInt32LE(),
    nonce: readFixed(br, 32, 'nonce'),
    network: options.network
  };
  if (options.height != null && wireHeight !== 0) {
    $.checkState(options.height === wireHeight, 'BTG header height does not match chain position');
  }
  var solutionLength = readCompactSize(br);
  $.checkState(solutionLength <= MAX_SOLUTION_SIZE, 'BTG solution exceeds 1344 bytes');
  info.solution = readFixed(br, solutionLength, 'solution');
  return info;
};

BlockHeader.fromBufferReader = function fromBufferReader(br, options) {
  return new BlockHeader(BlockHeader._fromBufferReader(br, options));
};

BlockHeader.prototype.setNetwork = function setNetwork(networkName) {
  var network = Networks.get(networkName);
  $.checkArgument(network, 'Unknown BTG network: ' + networkName);
  this.network = network;
  this._id = undefined;
  return this;
};

BlockHeader.prototype.toObject = BlockHeader.prototype.toJSON = function toObject() {
  return {
    hash: this.hash,
    version: this.version,
    prevHash: BufferUtil.reverse(this.prevHash).toString('hex'),
    merkleRoot: BufferUtil.reverse(this.merkleRoot).toString('hex'),
    height: this.height,
    wireHeight: this.wireHeight,
    reserved: BufferUtil.reverse(this.reserved).toString('hex'),
    time: this.time,
    bits: this.bits,
    nonce: BufferUtil.reverse(this.nonce).toString('hex'),
    solution: this.solution.toString('hex'),
    network: this.network.name
  };
};

BlockHeader.prototype.toBuffer = function toBuffer(legacy) {
  return this.toBufferWriter(null, legacy).concat();
};

BlockHeader.prototype.toString = function toString(legacy) {
  return this.toBuffer(legacy).toString('hex');
};

BlockHeader.prototype.toBufferWriter = function toBufferWriter(bw, legacy) {
  bw = bw || new BufferWriter();
  bw.writeInt32LE(this.version);
  bw.write(this.prevHash);
  bw.write(this.merkleRoot);
  if (!legacy) {
    bw.writeUInt32LE(this.wireHeight);
    bw.write(this.reserved);
  }
  bw.writeUInt32LE(this.time);
  bw.writeUInt32LE(this.bits);
  if (legacy) {
    bw.write(this.nonce.slice(0, 4));
  } else {
    bw.write(this.nonce);
    bw.writeVarintNum(this.solution.length);
    bw.write(this.solution);
  }
  return bw;
};

BlockHeader.prototype.getTargetDifficulty = function getTargetDifficulty(bits) {
  bits = bits || this.bits;
  var target = new BN(bits & 0xffffff);
  var mov = 8 * ((bits >>> 24) - 3);
  while (mov-- > 0) {
    target = target.mul(new BN(2));
  }
  return target;
};

BlockHeader.prototype.getDifficulty = function getDifficulty() {
  var difficulty1TargetBN = this.getTargetDifficulty(GENESIS_BITS).mul(new BN(Math.pow(10, 8)));
  var currentTargetBN = this.getTargetDifficulty();
  var difficultyString = difficulty1TargetBN.div(currentTargetBN).toString(10);
  var decimalPos = difficultyString.length - 8;
  difficultyString = difficultyString.slice(0, decimalPos) + '.' + difficultyString.slice(decimalPos);
  return parseFloat(difficultyString);
};

BlockHeader.prototype._getHash = function hash() {
  $.checkState(this.network && _.isNumber(this.network.forkHeight), 'BTG network with forkHeight is required');
  return Hash.sha256sha256(this.toBuffer(this.height < this.network.forkHeight));
};

var idProperty = {
  configurable: false,
  enumerable: true,
  get: function() {
    if (!this._id) {
      this._id = BufferReader(this._getHash()).readReverse().toString('hex');
    }
    return this._id;
  },
  set: _.noop
};
Object.defineProperty(BlockHeader.prototype, 'id', idProperty);
Object.defineProperty(BlockHeader.prototype, 'hash', idProperty);

BlockHeader.prototype.validTimestamp = function validTimestamp() {
  return this.time <= Math.round(new Date().getTime() / 1000) + BlockHeader.Constants.MAX_TIME_OFFSET;
};

BlockHeader.prototype.validProofOfWork = function validProofOfWork() {
  return new BN(this.id, 'hex').cmp(this.getTargetDifficulty()) <= 0;
};

BlockHeader.prototype.inspect = function inspect() {
  return '<BlockHeader ' + this.id + '>';
};

BlockHeader.Constants = {
  START_OF_HEADER: 8,
  EXTENDED_FIXED_SIZE: 140,
  MAX_SOLUTION_SIZE: MAX_SOLUTION_SIZE,
  MAX_TIME_OFFSET: 2 * 60 * 60,
  LARGEST_HASH: new BN('10000000000000000000000000000000000000000000000000000000000000000', 'hex')
};

module.exports = BlockHeader;
