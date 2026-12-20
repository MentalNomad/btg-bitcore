'use strict';

var Transaction = require('../../lib/transaction');

var vectors_valid = require('../data/bitcoind/tx_valid.json');
var vectors_invalid = require('../data/bitcoind/tx_invalid.json');

describe('Shared transaction wire serialization (not script validation)', function() {
  for (const [group, vectors] of [['valid', vectors_valid], ['invalid', vectors_invalid]]) {
    vectors.forEach((vector, index) => {
      if (vector.length > 1) {
        it(`round-trips ${group} BTC fixture #${index} as raw bytes`, function() {
          const hex = vector[1];
          Transaction(hex).serialize(true).should.equal(hex);
        });
      }
    });
  }
});
