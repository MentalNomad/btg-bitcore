import express from 'express';
import request from 'supertest';
import * as sinon from 'sinon';
import { expect } from 'chai';
import { RPC } from '../../../../src/rpc';
import { Config } from '../../../../src/services/config';
import { notarizationsRoute, resetNotarynetEvidenceCacheForTests } from '../../../../src/routes/api/notarizations';
import { NOTARYNET_CHALLENGE_HASH, NOTARYNET_GENESIS } from '../../../../src/modules/bitcoin-gold/notarynet';

const hash = (digit: string) => digit.repeat(64);
const app = express();
app.use('/api/:chain/:network/notarizations', notarizationsRoute.router);

describe('GET /api/BTG/notarynet/notarizations', () => {
  const sandbox = sinon.createSandbox();
  let call: sinon.SinonStub;

  beforeEach(() => {
    resetNotarynetEvidenceCacheForTests();
    sandbox.stub(Config, 'chainConfig').returns({
      notarynetChallenge: '51',
      rpc: { host: '127.0.0.1', port: 38432, username: 'test', password: 'test' }
    } as any);
    call = sandbox.stub(RPC.prototype, 'asyncCall');
  });

  afterEach(() => sandbox.restore());

  it('rejects evidence requests for a non-BTG chain before making RPC calls', async () => {
    const response = await request(app).get('/api/BTC/notarynet/notarizations');
    expect(response.status).to.equal(404);
    expect(call.called).to.equal(false);
  });

  function status(tip: string, height: number) {
    return {
      api_version: 1, network: { chain: 'notarynet', genesis_hash: NOTARYNET_GENESIS, challenge_hash: NOTARYNET_CHALLENGE_HASH },
      status: 'ready', validation: 'intrinsic-pow', history: 'complete-active-chain-when-ready',
      snapshot: { active_tip: tip, active_height: height, indexed_tip: tip, indexed_height: height, synced: true }
    };
  }

  function feed(tip: string, height: number, events: any[], nextHeight: number, done: boolean, scannedBlocks: number) {
    return {
      ...status(tip, height), events, next_height: nextHeight, next_offset: 0,
      scanned_blocks: scannedBlocks, done
    };
  }

  function noteHeader(parent: string, wireHeight = 536200) {
    const lib = require('@bitpay-labs/bitcore-lib-btg');
    const network = lib.Networks.createNotarynet();
    const Header = require('@bitpay-labs/bitcore-lib-btg/lib/block/blockheader');
    const bytes = Buffer.alloc(241);
    bytes.writeUInt32LE(1, 0);
    Buffer.from(parent, 'hex').reverse().copy(bytes, 4);
    bytes.writeUInt32LE(wireHeight, 68);
    bytes.writeUInt32LE(1700000000, 100);
    bytes.writeUInt32LE(0x1d00ffff, 104);
    bytes[140] = 100;
    const parsed = Header.fromBuffer(bytes, { height: 536200, network });
    return { header: bytes.toString('hex'), hash: parsed.id, parent };
  }

  it('answers height queries on a complete empty snapshot', async () => {
    call.onFirstCall().resolves(status(hash('a'), 1));
    call.onSecondCall().resolves(feed(hash('a'), 1, [], 2, true, 2));
    const response = await request(app).get('/api/BTG/notarynet/notarizations?height=536200');
    expect(response.status).to.equal(200);
    expect(response.body.lookup).to.deep.equal({ status: 'not_found', height: 536200 });
  });

  it('drops B-page evidence when B ceases to be the verified ancestor before page two', async () => {
    const a = hash('a');
    const b = hash('b');
    const c = hash('c');
    const orphan = noteHeader(hash('0'));
    const replacement = noteHeader(hash('1'));
    const orphanEvent = {
      btg_block_hash: orphan.hash, btg_previous_hash: orphan.parent, btg_height: 536200,
      notary_block_hash: hash('2'), notary_height: 2, txid: hash('3'), vout: 0,
      confirmations: 2, status: 'notarized', header: orphan.header
    };
    const replacementEvent = {
      btg_block_hash: replacement.hash, btg_previous_hash: replacement.parent, btg_height: 536200,
      notary_block_hash: hash('4'), notary_height: 3, txid: hash('5'), vout: 1,
      confirmations: 2, status: 'notarized', header: replacement.header
    };
    const statuses = [status(a, 1), status(b, 3), status(c, 4), status(c, 4)];
    let statusIndex = 0;
    let feedCalls = 0;
    call.callsFake(async (method: string, params: any[]) => {
      if (method === 'getnotarizationstatus') return statuses[Math.min(statusIndex++, statuses.length - 1)];
      if (method === 'getblockhash') return params[0] === 1 ? a : c;
      if (method === 'getnotarizationfeed') {
        feedCalls++;
        if (feedCalls === 1) return feed(a, 1, [], 2, true, 2);
        if (feedCalls === 2) return feed(b, 3, [orphanEvent], 3, false, 1);
        if (feedCalls === 3) throw { code: -8, message: 'notarization snapshot mismatch; refresh and retry' };
        if (feedCalls === 4) return feed(c, 4, [replacementEvent], 5, true, 5);
        throw new Error('Unexpected evidence feed call');
      }
      throw new Error(`Unexpected RPC method ${method}`);
    });

    const initial = await request(app).get('/api/BTG/notarynet/notarizations');
    expect(initial.status).to.equal(200);
    expect(initial.body.status).to.equal('ready');

    const raced = await request(app).get('/api/BTG/notarynet/notarizations');
    expect(raced.status).to.equal(503);
    expect(raced.body.status).to.equal('syncing');
    expect(raced.body.notes).to.deep.equal([]);

    const caughtUp = await request(app).get('/api/BTG/notarynet/notarizations');
    expect(caughtUp.status).to.equal(200);
    expect(caughtUp.body.status).to.equal('ready');
    expect(caughtUp.body.notes.map((entry: any) => entry.hash)).to.deep.equal([replacement.hash]);

    const orphanLookup = await request(app).get(`/api/BTG/notarynet/notarizations?hash=${orphan.hash}`);
    expect(orphanLookup.body.lookup.status).to.equal('not_found');
    const replacementLookup = await request(app).get(`/api/BTG/notarynet/notarizations?hash=${replacement.hash}`);
    expect(replacementLookup.body.lookup.status).to.equal('found');
    expect(feedCalls).to.equal(4);
  });

  it('rejects a 241-byte note header whose embedded height is zero', async () => {
    const a = hash('a');
    const malformed = noteHeader(hash('0'), 0);
    const event = {
      btg_block_hash: malformed.hash, btg_previous_hash: malformed.parent, btg_height: 536200,
      notary_block_hash: hash('2'), notary_height: 1, txid: hash('3'), vout: 0,
      confirmations: 1, status: 'notarized', header: malformed.header
    };
    call.callsFake(async (method: string) => {
      if (method === 'getnotarizationstatus') return status(a, 1);
      if (method === 'getnotarizationfeed') return feed(a, 1, [event], 2, true, 2);
      throw new Error(`Unexpected RPC method ${method}`);
    });
    const response = await request(app).get('/api/BTG/notarynet/notarizations');
    expect(response.status).to.equal(503);
    expect(response.body.status).to.not.equal('ready');
  });

  for (const scenario of ['unscanned height', 'out-of-order inclusions']) {
    it(`rejects feed events with ${scenario}`, async () => {
      const a = hash('a');
      const header = noteHeader(hash('0'));
      const otherHeader = noteHeader(hash('1'));
      const event = (notaryHeight: number, source = header) => ({
        btg_block_hash: source.hash, btg_previous_hash: source.parent, btg_height: 536200,
        notary_block_hash: hash('2'), notary_height: notaryHeight, txid: hash('3'), vout: 0,
        confirmations: 4 - notaryHeight, status: 'notarized', header: source.header
      });
      call.callsFake(async (method: string) => {
        if (method === 'getnotarizationstatus') return status(a, 3);
        if (method === 'getnotarizationfeed') return scenario === 'unscanned height'
          ? feed(a, 3, [event(2)], 2, false, 2)
          : feed(a, 3, [event(2), event(1, otherHeader)], 4, true, 4);
        throw new Error(`Unexpected RPC method ${method}`);
      });
      const response = await request(app).get('/api/BTG/notarynet/notarizations');
      expect(response.status).to.equal(503);
      expect(response.body.status).to.not.equal('ready');
    });
  }
});
