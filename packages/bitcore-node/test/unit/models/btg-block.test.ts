import { expect } from 'chai';
import { deriveBitcoinBlockHeight } from '../../../src/models/block';
import { BitcoinHeaderObj } from '../../../src/types/namespaces/Bitcoin';

function header(height: number, wireHeight: number): BitcoinHeaderObj {
  return {
    prevHash: '00'.repeat(32),
    hash: '11'.repeat(32),
    time: 1,
    version: 1,
    merkleRoot: '22'.repeat(32),
    bits: 0x1d00ffff,
    nonce: '00'.repeat(32),
    height,
    wireHeight
  };
}

describe('BTG block height validation', function() {
  it('accepts zero wire heights only before each network activation boundary', function() {
    expect(deriveBitcoinBlockHeight({
      chain: 'BTG', network: 'mainnet', previousHeight: 491405, header: header(491406, 0)
    })).to.equal(491406);
    expect(deriveBitcoinBlockHeight({
      chain: 'BTG', network: 'testnet', initialHeight: 0, header: header(0, 0)
    })).to.equal(0);
    expect(deriveBitcoinBlockHeight({
      chain: 'BTG', network: 'regtest', previousHeight: 1998, header: header(1999, 0)
    })).to.equal(1999);
  });

  it('accepts embedded heights matching chain position at each activation boundary', function() {
    expect(deriveBitcoinBlockHeight({
      chain: 'BTG', network: 'mainnet', previousHeight: 491406, header: header(491407, 491407)
    })).to.equal(491407);
    expect(deriveBitcoinBlockHeight({
      chain: 'BTG', network: 'testnet', previousHeight: 0, header: header(1, 1)
    })).to.equal(1);
    expect(deriveBitcoinBlockHeight({
      chain: 'BTG', network: 'regtest', previousHeight: 1999, header: header(2000, 2000)
    })).to.equal(2000);
  });

  it('rejects missing embedded heights at every activation boundary', function() {
    const cases = [
      { network: 'mainnet', previousHeight: 491406, height: 491407 },
      { network: 'testnet', previousHeight: 0, height: 1 },
      { network: 'regtest', previousHeight: 1999, height: 2000 }
    ];
    for (const testCase of cases) {
      expect(() => deriveBitcoinBlockHeight({
        chain: 'BTG',
        network: testCase.network,
        previousHeight: testCase.previousHeight,
        header: header(testCase.height, 0)
      })).to.throw('must include its embedded height');
    }
  });

  it('rejects a post-fork embedded height mismatch', function() {
    expect(() => deriveBitcoinBlockHeight({
      chain: 'BTG', network: 'mainnet', previousHeight: 536198, header: header(536200, 536200)
    })).to.throw('does not match derived chain height');
  });
});
