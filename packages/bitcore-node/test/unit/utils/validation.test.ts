import { expect } from 'chai';
import { Libs } from '../../../src/providers/libs';
import { validateAddress } from '../../../src/utils/validation';

describe('BTG address validation', function() {
  before(function() {
    Libs.register('BTG', '@bitpay-labs/bitcore-lib-btg', '@bitpay-labs/bitcore-p2p-btg');
  });

  it('accepts BTG regtest addresses', function() {
    const address = 'btgrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kpr4nav';
    expect(validateAddress('BTG', 'regtest', address)).to.equal(true);
  });

  it('rejects malformed and cross-network inputs without throwing', function() {
    expect(validateAddress('BTG', 'regtest', 'not-a-btg-address')).to.equal(false);
    expect(validateAddress('BTG', 'mainnet', 'btgrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kpr4nav')).to.equal(false);
  });
});
