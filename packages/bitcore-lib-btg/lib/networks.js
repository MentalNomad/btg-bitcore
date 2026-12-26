'use strict';
var BufferUtil = require('./util/buffer');
var JSUtil = require('./util/js');
var networks = [];
var networkMaps = {};

/**
 * A network is merely a map containing values that correspond to version
 * numbers for each bitcoin network. Currently only supporting "livenet"
 * (a.k.a. "mainnet") and "testnet".
 * @constructor
 */
function Network() {}

Network.prototype.toString = function toString() {
  return this.name;
};

/**
 * @function
 * @member Networks#get
 * Retrieves the network associated with a magic number or string.
 * @param {string|number|Network} arg
 * @param {string|Array} keys - if set, only check if the magic number associated with this name matches
 * @return Network
 */
function get(arg, keys) {
  if (~networks.indexOf(arg)) {
    return arg;
  }
  if (keys) {
    if (!Array.isArray(keys)) {
      keys = [keys];
    }
    for (const index in networks) {
      if (keys.some(key => networks[index][key] === arg)) {
        return networks[index];
      }
    }
    return undefined;
  }
  if (networkMaps[arg] && networkMaps[arg].length >= 1) {
    return networkMaps[arg][0];
  } else {
    return networkMaps[arg];
  }
}

/**
 * @function
 * @member Networks#is
 * Returns true if the string is the network name or alias
 * @param {string} str - A string to check
 * @return boolean
 */
function is(str) {
  return this.name == str || this.alias == str;
}

/**
 * @function
 * @member Networks#add
 * Will add a custom Network
 * @param {Object} data
 * @param {string} data.name - The name of the network
 * @param {string} data.alias - The aliased name of the network
 * @param {Number} data.pubkeyhash - The publickey hash prefix
 * @param {Number} data.privatekey - The privatekey prefix
 * @param {Number} data.scripthash - The scripthash prefix
 * @param {string} data.bech32prefix - The native segwit prefix
 * @param {Number} data.xpubkey - The extended public key magic
 * @param {Number} data.xprivkey - The extended private key magic
 * @param {Number} data.forkHeight - First height using BTG's extended header and ForkID rules
 * @param {Number} data.equihashForkHeight - First height using Equihash 144,5
 * @param {Array}  data.variants - An array of variants
 * @param {string} data.variants.name - The name of the variant
 * @param {Number} data.variants.networkMagic - The network magic number
 * @param {Number} data.variants.port - The network port
 * @param {Array}  data.variants.dnsSeeds - An array of dns seeds
 * @return Network
 */
function addNetwork(data) {
  var network = new Network();

  JSUtil.defineImmutable(network, {
    name: data.name,
    alias: data.alias,
    is: data.is,
    pubkeyhash: data.pubkeyhash,
    privatekey: data.privatekey,
    scripthash: data.scripthash,
    bech32prefix: data.bech32prefix,
    xpubkey: data.xpubkey,
    xprivkey: data.xprivkey,
    forkHeight: data.forkHeight,
    equihashForkHeight: data.equihashForkHeight,
    challengeHash: data.challengeHash
  });

  if (data.networkMagic) {
    JSUtil.defineImmutable(network, {
      networkMagic: BufferUtil.integerAsBuffer(data.networkMagic)
    });
  }

  if (data.port) {
    JSUtil.defineImmutable(network, {
      port: data.port
    });
  }

  if (data.dnsSeeds) {
    JSUtil.defineImmutable(network, {
      dnsSeeds: data.dnsSeeds
    });
  }

  for (const value of Object.values(network)) {
    if (value != null && typeof value !== 'object') {
      if (!networkMaps[value]) {
        networkMaps[value] = [];
      }
      networkMaps[value].push(network);
    }
  };

  networks.push(network);

  for (const variant of data.variants || []) {
    addNetwork({
      ...data,
      variants: undefined,
      ...variant,
    });
  }

  return network;
}

/**
 * @function
 * @member Networks#remove
 * Will remove a custom network
 * @param {Network} network
 */
function removeNetwork(network) {
  if (typeof network !== 'object') {
    network = get(network);
  }
  for (var i = 0; i < networks.length; i++) {
    if (networks[i] === network) {
      networks.splice(i, 1);
    }
  }
  for (var key in networkMaps) {
    if (networkMaps[key].length) {
      const index = networkMaps[key].indexOf(network);
      if (index >= 0) {
        networkMaps[key].splice(index, 1);
      }
      if (networkMaps[key].length === 0) {
        delete networkMaps[key];
      }
    } else if (networkMaps[key] === network) {
      delete networkMaps[key];
    }
  }
}

addNetwork({
  name: 'livenet',
  alias: 'mainnet',
  is,
  pubkeyhash: 0x26,
  privatekey: 0x80,
  scripthash: 0x17,
  bech32prefix: 'btg',
  xpubkey: 0x0488b21e,
  xprivkey: 0x0488ade4,
  forkHeight: 491407,
  equihashForkHeight: 536200,
  networkMagic: 0xe1476d44,
  port: 8338,
  dnsSeeds: [
    'eu-dnsseed.bitcoingold-official.org',
    'dnsseed.btgofficial.org',
    'dnsseed.bitcoingold.dev',
    'dnsseed.4btg.org'
  ]
});

/**
 * @instance
 * @member Networks#livenet
 */
var livenet = get('livenet');

addNetwork({
  name: 'testnet',
  alias: 'testnet3',
  is,
  pubkeyhash: 0x6f,
  privatekey: 0xef,
  scripthash: 0xc4,
  bech32prefix: 'tbtg',
  xpubkey: 0x043587cf,
  xprivkey: 0x04358394,
  forkHeight: 1,
  equihashForkHeight: 14300,
  networkMagic: 0xe2486e45,
  port: 18338,
  dnsSeeds: [
    'eu-test-dnsseed.bitcoingold-official.org',
    'test-dnsseed.btgofficial.org',
    'test-dnsseed.bitcoingold.dev',
    'tdnsseed.4btg.org'
  ]
});

/**
 * @instance
 * @member Networks#testnet
 */
var testnet = get('testnet');
var testnet3 = testnet;

addNetwork({
  name: 'regtest',
  alias: 'dev',
  is,
  pubkeyhash: 0x6f,
  privatekey: 0xef,
  scripthash: 0xc4,
  bech32prefix: 'btgrt',
  xpubkey: 0x043587cf,
  xprivkey: 0x04358394,
  forkHeight: 2000,
  equihashForkHeight: 2001,
  networkMagic: 0xfabfb5da,
  port: 18444,
  dnsSeeds: []
});

/**
 * @instance
 * @member Networks#regtest
 */
var regtest = get('regtest');
var notarynetNetworks = {};

// Notarynet has its own message magic derived from the serialized challenge
// vector. Keep the network object per worker so private challenge overrides
// never mutate the shared BTG network definitions.
function compactSize(value) {
  if (value < 0xfd) return Buffer.from([value]);
  if (value <= 0xffff) {
    const out = Buffer.alloc(3); out[0] = 0xfd; out.writeUInt16LE(value, 1); return out;
  }
  throw new Error('Notarynet challenge script is too large');
}

function challengeNetwork(challengeScript = '51') {
  if (typeof challengeScript !== 'string' || challengeScript.length % 2 || !/^(?:[0-9a-f]{2})*$/i.test(challengeScript)) {
    throw new Error('notarynetChallenge must be an even-length hex script');
  }
  const script = Buffer.from(challengeScript, 'hex');
  if (script.length === 0 || script.length > 10000) throw new Error('notarynetChallenge must contain 1 to 10000 bytes');
  const serialized = Buffer.concat([compactSize(script.length), script]);
  const firstHash = require('crypto').createHash('sha256').update(serialized).digest();
  const hash = require('crypto').createHash('sha256').update(firstHash).digest();
  const magic = hash.readUInt32BE(0);
  const existing = get('notarynet');
  const displayedHash = Buffer.from(hash).reverse().toString('hex');
  const name = challengeScript.toLowerCase() === '51' ? 'notarynet' : `notarynet-${hash.toString('hex').slice(0, 8)}`;
  if (notarynetNetworks[displayedHash]) return notarynetNetworks[displayedHash];
  if (existing && existing.challengeHash === displayedHash) return existing;
  notarynetNetworks[displayedHash] = addNetwork({
    name, alias: name, is,
    pubkeyhash: 111, privatekey: 239, scripthash: 196,
    bech32prefix: 'tnbtg', xpubkey: 0x043587cf, xprivkey: 0x04358394,
    forkHeight: 1, equihashForkHeight: 1,
    networkMagic: magic, port: 38438, dnsSeeds: [], challengeHash: displayedHash
  });
  return notarynetNetworks[displayedHash];
}
var notarynet = challengeNetwork();

/**
 * @function
 * @deprecated
 * @member Networks#enableRegtest
 * Will enable regtest features for testnet
 */
function enableRegtest() {
  testnet.regtestEnabled = true;
}

/**
 * @function
 * @deprecated
 * @member Networks#disableRegtest
 * Will disable regtest features for testnet
 */
function disableRegtest() {
  testnet.regtestEnabled = false;
}

/**
 * @namespace Networks
 */
module.exports = {
  add: addNetwork,
  remove: removeNetwork,
  defaultNetwork: livenet,
  livenet: livenet,
  mainnet: livenet,
  testnet: testnet,
  testnet3: testnet3,
  regtest: regtest,
  notarynet: notarynet,
  createNotarynet: challengeNetwork,
  get: get,
  enableRegtest: enableRegtest,
  disableRegtest: disableRegtest
};
