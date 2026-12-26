import { expect } from 'chai';
import BitcoinGoldModule from '../../../src/modules/bitcoin-gold';

describe('BitcoinGoldModule', function() {
  it('registers the isolated BTG libraries and standard UTXO services', function() {
    const calls: any[] = [];
    const services: any = {
      Libs: { register: (...args: any[]) => calls.push(['libs', ...args]) },
      P2P: { register: (...args: any[]) => calls.push(['p2p', ...args]) },
      CSP: { registerService: (...args: any[]) => calls.push(['csp', ...args]) },
      Verification: { register: (...args: any[]) => calls.push(['verification', ...args]) }
    };

    new BitcoinGoldModule(services, 'BTG', 'regtest', {} as any);

    expect(calls[0]).to.deep.equal([
      'libs', 'BTG', '@bitpay-labs/bitcore-lib-btg', '@bitpay-labs/bitcore-p2p-btg'
    ]);
    expect(calls.map(call => call.slice(0, 3))).to.deep.equal([
      ['libs', 'BTG', '@bitpay-labs/bitcore-lib-btg'],
      ['p2p', 'BTG', 'regtest'],
      ['csp', 'BTG', 'regtest'],
      ['verification', 'BTG', 'regtest']
    ]);
  });
});
