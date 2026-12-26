import { expect } from 'chai';
import * as sinon from 'sinon';
import { BitcoinP2PWorker } from '../../../../src/modules/bitcoin/p2p';
import { NOTARYNET_GENESIS } from '../../../../src/modules/bitcoin-gold/notarynet';
import { StateStorage } from '../../../../src/models/state';
import { ChainStateProvider } from '../../../../src/providers/chain-state';
import { Libs } from '../../../../src/providers/libs';
import { RPC } from '../../../../src/rpc';

const TESTNET3_GENESIS = '00000000e0781ebe24b91eedc293adfea2f557b53ec379e78959de3853e6f9f6';

describe('BTG genesis-only network synchronization', () => {
  const sandbox = sinon.createSandbox();
  let localTip: sinon.SinonStub;
  let rpc: sinon.SinonStub;
  let finished: sinon.SinonStub;

  beforeEach(() => {
    sandbox.stub(Libs, 'get').returns({
      lib: require('@bitpay-labs/bitcore-lib-btg'), p2p: require('@bitpay-labs/bitcore-p2p-btg')
    } as any);
    finished = sandbox.stub().resolves();
    sandbox.stub(StateStorage, 'collection').get(() => ({
      findOne: async () => ({}), findOneAndUpdate: finished
    }));
    localTip = sandbox.stub(ChainStateProvider, 'getLocalTip').resolves(null);
    sandbox.stub(ChainStateProvider, 'getLocatorHashes').resolves(['0'.repeat(64)]);
    rpc = sandbox.stub(RPC.prototype, 'asyncCall');
  });

  afterEach(() => sandbox.restore());

  function worker(network: string, expected: string, overrides: any = {}) {
    const instance = new BitcoinP2PWorker({chain: 'BTG', network, chainConfig: {
      trustedPeers: [], rpc: {host: '127.0.0.1', port: 38432, username: 'test', password: 'test'}, ...overrides
    }});
    sandbox.stub(instance, 'getHeaders').resolves([]);
    const received = sandbox.stub(instance, 'getBlock').resolves({hash: expected, header: {prevHash: Buffer.alloc(32)}} as any);
    const imported = sandbox.stub(instance, 'processBlock').resolves();
    rpc.resolves(expected);
    return {instance, received, imported};
  }

  for (const [network, expected] of [['testnet3', TESTNET3_GENESIS], ['notarynet', NOTARYNET_GENESIS]]) {
    it(`indexes ${network} genesis when the connected peer has no later headers`, async () => {
      const {instance, received, imported} = worker(network, expected);
      expect(await instance.sync()).to.equal(true);
      expect(received.calledOnceWithExactly(expected)).to.equal(true);
      expect(imported.calledOnce).to.equal(true);
      expect(finished.calledOnce).to.equal(true);
    });
  }

  it('rejects a mismatched RPC genesis before importing or declaring synchronization complete', async () => {
    const {instance, received, imported} = worker('testnet3', TESTNET3_GENESIS);
    rpc.resolves(NOTARYNET_GENESIS);
    let error: any;
    try { await instance.sync(); } catch (caught) { error = caught; }
    expect(error?.message).to.contain('genesis does not match');
    expect(received.called || imported.called || finished.called).to.equal(false);
    expect(instance.isSyncing).to.equal(false);
  });

  it('rejects a different block delivered for the verified genesis request', async () => {
    const {instance, received, imported} = worker('testnet3', TESTNET3_GENESIS);
    received.resolves({hash: NOTARYNET_GENESIS, header: {prevHash: Buffer.alloc(32)}} as any);
    let error: any;
    try { await instance.sync(); } catch (caught) { error = caught; }
    expect(error?.message).to.contain('Received BTG genesis');
    expect(imported.called || finished.called).to.equal(false);
  });

  it('preserves a local height-zero tip without refetching genesis', async () => {
    const {instance, received, imported} = worker('testnet3', TESTNET3_GENESIS);
    localTip.resolves({height: 0, hash: TESTNET3_GENESIS} as any);
    await instance.sync();
    expect(rpc.called || received.called || imported.called).to.equal(false);
  });

  it('preserves an explicit synchronization start', async () => {
    const {instance, received, imported} = worker('notarynet', NOTARYNET_GENESIS, {syncStartHeight: 10});
    await instance.sync();
    expect(rpc.called || received.called || imported.called).to.equal(false);
  });
});
