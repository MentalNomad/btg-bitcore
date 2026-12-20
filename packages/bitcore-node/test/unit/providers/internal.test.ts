import { expect } from 'chai';
import * as sinon from 'sinon';
import { CoinStorage } from '../../../src/models/coin';
import { TransactionStorage } from '../../../src/models/transaction';
import { InternalStateProvider } from '../../../src/providers/chain-state/internal/internal';
import { Storage } from '../../../src/services/storage';

describe('Internal Chain State Provider', function() {
  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  it('scopes transaction and coin lookups by chain and network', async function() {
    const transactionCollection = {
      findOne: sandbox.stub().resolves({
        chain: 'BTG',
        network: 'regtest',
        txid: 'shared-txid',
        blockHeight: 42
      })
    };
    const coinCursor = {
      addCursorFlag: sandbox.stub().returnsThis(),
      toArray: sandbox.stub().resolves([])
    };
    const coinCollection = {
      find: sandbox.stub().returns(coinCursor)
    };
    sandbox.stub(TransactionStorage, 'collection').get(() => transactionCollection as any);
    sandbox.stub(CoinStorage, 'collection').get(() => coinCollection as any);

    const provider = new InternalStateProvider('BTG');
    sandbox.stub(provider, 'getLocalTip').resolves({ height: 50 } as any);

    await provider.getCoinsForTx({ chain: 'BTG', network: 'regtest', txid: 'shared-txid' });

    expect(transactionCollection.findOne.firstCall.args[0]).to.deep.equal({
      chain: 'BTG',
      network: 'regtest',
      txid: 'shared-txid'
    });
    expect(coinCollection.find.firstCall.args[0]).to.deep.equal({
      chain: 'BTG',
      network: 'regtest',
      spentTxid: 'shared-txid'
    });
    expect(coinCollection.find.secondCall.args[0]).to.deep.equal({
      chain: 'BTG',
      network: 'regtest',
      mintTxid: 'shared-txid'
    });
  });

  it('does not fall through to another chain with the same txid', async function() {
    const transactionCollection = { findOne: sandbox.stub().resolves(null) };
    sandbox.stub(TransactionStorage, 'collection').get(() => transactionCollection as any);
    const provider = new InternalStateProvider('BTG');

    try {
      await provider.getCoinsForTx({ chain: 'BTG', network: 'regtest', txid: 'btc-only-txid' });
      throw new Error('expected getCoinsForTx to reject');
    } catch (err: any) {
      expect(err.message).to.equal('No such transaction btc-only-txid');
    }
    expect(transactionCollection.findOne.firstCall.args[0]).to.deep.equal({
      chain: 'BTG',
      network: 'regtest',
      txid: 'btc-only-txid'
    });
  });

  it('returns tip-relative confirmations for address-history coins', async function() {
    const stream = sandbox.stub(Storage, 'apiStreamingFind');
    const provider = new InternalStateProvider('BTG');
    sandbox.stub(provider, 'getLocalTip').resolves({ height: 2122 } as any);

    await provider.streamAddressTransactions({
      chain: 'BTG',
      network: 'regtest',
      address: 'btgrt1qcsh8a7f0mdsr47zy6pj04tv4mwdumlfaamyx32',
      args: {},
      req: {} as any,
      res: {} as any
    });

    const transform = stream.firstCall.args[5];
    const confirmed = JSON.parse(transform({
      chain: 'BTG',
      network: 'regtest',
      mintHeight: 2121,
      mintTxid: 'confirmed',
      script: Buffer.alloc(0)
    }));
    const pending = JSON.parse(transform({
      chain: 'BTG',
      network: 'regtest',
      mintHeight: -1,
      mintTxid: 'pending',
      script: Buffer.alloc(0)
    }));

    expect(confirmed.confirmations).to.equal(2);
    expect(pending.confirmations).to.equal(0);
  });
});
