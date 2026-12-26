import {
  getApiRoot,
  getDefaultNetwork,
  getLib,
  getName,
} from './helper-methods';
import {determineInputType} from './search-helper-methods';
import {INSIGHT_VERSION, SUPPORTED_CURRENCIES} from './constants';

describe('Bitcoin Gold Insight configuration', () => {
  it('routes BTG to the explicit same-origin local API by default', () => {
    expect(getApiRoot('BTG')).toBe('/api');
    expect(getDefaultNetwork('BTG')).toBe('regtest');
    expect(getApiRoot('BTG')).not.toContain('api.bitcore.io');
  });

  it('presents a BTG-only local candidate with an explicit candidate version', () => {
    expect(SUPPORTED_CURRENCIES).toEqual(['BTG']);
    expect(INSIGHT_VERSION).toBe('10.0.11-btg.4');
  });

  it('fails closed for unknown currencies', () => {
    expect(() => getApiRoot('UNKNOWN')).toThrow('Unsupported Insight currency');
    expect(() => getLib('UNKNOWN')).toThrow('Unsupported Insight currency');
    expect(() => getName('UNKNOWN')).toThrow('Unsupported Insight currency');
    expect(() => getApiRoot('BTC')).toThrow('Unsupported Insight currency');
    expect(() => getDefaultNetwork('ETH')).toThrow('Unsupported Insight currency');
  });

  it('uses the isolated BTG library and branding', () => {
    const btg = getLib('BTG');
    expect(getName('BTG')).toBe('Bitcoin Gold');
    expect(btg.Networks.mainnet.pubkeyhash).toBe(0x26);
    expect(btg.Networks.regtest.forkHeight).toBe(2000);
  });

  it('recognizes BTG legacy and regtest SegWit searches', async () => {
    const legacy = await determineInputType('GUXByHDZqR2HXDJi64Ub7LA8Wj7YGsFh8K');
    expect(legacy).toEqual(expect.arrayContaining([
      expect.objectContaining({chainNetwork: {chain: 'BTG', network: 'mainnet'}}),
    ]));

    const regtest = await determineInputType('btgrt1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq0l98cr');
    expect(regtest).toEqual(expect.arrayContaining([
      expect.objectContaining({chainNetwork: {chain: 'BTG', network: 'regtest'}}),
    ]));
  });

  it('includes both supported testnet routes for tbtg addresses', async () => {
    const candidates = await determineInputType('tbtg1qw508d6qejxtdg4y5r3zarvary0c5xw7kduvadh');
    expect(candidates.map(item => item.chainNetwork.network)).toEqual(expect.arrayContaining(['testnet3', 'testnet']));
  });

  it('offers testnet3 and notarynet search candidates for shared BTG inputs', async () => {
    const legacy = await determineInputType('m' + '1'.repeat(26));
    const blockOrTx = await determineInputType('a'.repeat(64));
    const height = await determineInputType('1234567');
    for (const candidates of [legacy, blockOrTx, height]) {
      expect(candidates).toEqual(expect.arrayContaining([
        expect.objectContaining({chainNetwork: {chain: 'BTG', network: 'testnet3'}}),
        expect.objectContaining({chainNetwork: {chain: 'BTG', network: 'notarynet'}}),
      ]));
    }
  });
});
