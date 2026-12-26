import express, { Request, Response } from 'express';
import { RPC } from '../../rpc';
import { Config } from '../../services/config';
import { isNotarynetSnapshotReady, NOTARYNET_GENESIS, notarynetChallengeHash, validateNotarynetRpcIdentity } from '../../modules/bitcoin-gold/notarynet';
import { advanceEvidenceCursor, branchTips, changeEvidenceSnapshot, commitEvidenceSnapshot, createEvidenceCache, evidenceWeight, findBranchHeight, insertEvidence, resetEvidenceCache, validateEvidenceFeedBounds, type NotaryEvidence, type NotaryEvidenceCache } from '../../modules/bitcoin-gold/notarynet-cache';
import type { IUtxoNetworkConfig } from '../../types/Config';

const router = express.Router({ mergeParams: true });
const GENESIS = NOTARYNET_GENESIS;
const MAX_RECORDS = 100000;
const PAGES_PER_REFRESH = 4;
const PAGE_SIZE = 100;
const HASH = /^[0-9a-f]{64}$/i;

type Evidence = NotaryEvidence;
type Cache = NotaryEvidenceCache;
const caches = new Map<string, Cache>();

export function resetNotarynetEvidenceCacheForTests() {
  caches.clear();
}

function safeInteger(value: unknown, label: string, min = 0): number {
  if (!Number.isSafeInteger(value) || (value as number) < min) throw new Error(`Invalid evidence ${label}`);
  return value as number;
}
function uint32(value: unknown, label: string, min = 0): number {
  const result = safeInteger(value, label, min);
  if (result > 0xffffffff) throw new Error(`Invalid evidence ${label}`);
  return result;
}
function validHash(value: unknown, label: string): string {
  if (typeof value !== 'string' || !HASH.test(value)) throw new Error(`Invalid evidence ${label}`);
  return value.toLowerCase();
}
function validateIdentity(status: any, expectedChallenge: string) {
  validateNotarynetRpcIdentity(status, expectedChallenge);
}
function validateEvent(event: any, snapshotHeight: number, network: any): Evidence {
  const hash = validHash(event?.btg_block_hash, 'BTG hash');
  const previousHash = validHash(event?.btg_previous_hash, 'BTG parent hash');
  const height = uint32(event?.btg_height, 'BTG height', 536200);
  const notaryHash = validHash(event?.notary_block_hash, 'notary hash');
  const notaryHeight = uint32(event?.notary_height, 'notary height');
  const txid = validHash(event?.txid, 'transaction id');
  const vout = uint32(event?.vout, 'output index');
  const depth = uint32(event?.confirmations, 'depth', 1);
  if (event?.status !== 'notarized' || notaryHeight > snapshotHeight || depth !== snapshotHeight - notaryHeight + 1) {
    throw new Error('Inconsistent notarization confirmation depth');
  }
  if (typeof event?.header !== 'string' || !/^(?:[0-9a-f]{2})*$/i.test(event.header)) {
    throw new Error('Invalid BTG header encoding');
  }
  const headerBuffer = Buffer.from(event.header, 'hex');
  if (headerBuffer.length !== 241 || headerBuffer[140] !== 100) throw new Error('Invalid BTG header solution framing');
  if (headerBuffer.readUInt32LE(68) !== height) throw new Error('BTG evidence header embedded height does not match');
  const Header = require('@bitpay-labs/bitcore-lib-btg/lib/block/blockheader');
  const parsed = Header.fromBuffer(headerBuffer, { height, network });
  if (parsed.id !== hash || parsed.height !== height || parsed.prevHash.toString('hex') !== Buffer.from(previousHash, 'hex').reverse().toString('hex')) {
    throw new Error('BTG evidence header does not match its hash, height or parent');
  }
  return { hash, previousHash, height, notaryHash, notaryHeight, txid, vout, depth, eventOrder: 0 };
}
function configChallenge(config: any): { script: string; hash: string } {
  const script = config.notarynetChallenge || '51';
  return { script, hash: notarynetChallengeHash(script) };
}
function sourceRpc(network: string): RPC {
  const config = Config.chainConfig({ chain: 'BTG', network }) as IUtxoNetworkConfig & { notarynetChallenge?: string };
  if (!config?.rpc) throw new Error('Configured Core RPC is unavailable');
  return new RPC(config.rpc.username, config.rpc.password, config.rpc.host, config.rpc.port, config.rpc.protocol);
}
const emptyCache = createEvidenceCache;
async function updateEvidence(network: string) {
  const source = sourceRpc(network);
  const config = Config.chainConfig({ chain: 'BTG', network }) as any;
  const expected = configChallenge(config).hash;
  let cache = caches.get(network);
  if (!cache || cache.challenge !== expected || cache.genesis !== GENESIS) {
    cache = emptyCache(GENESIS, expected); caches.set(network, cache);
  }
  const status = await source.asyncCall<any>('getnotarizationstatus', []);
  validateIdentity(status, expected);
  const snapshotHash = validHash(status.snapshot.indexed_tip, 'snapshot hash');
  const snapshotHeight = status.snapshot.indexed_height === -1 && status.status === 'index_not_ready'
    ? 0 : uint32(status.snapshot.indexed_height, 'snapshot height');
  if (!isNotarynetSnapshotReady(status)) {
    resetEvidenceCache(cache);
    commitEvidenceSnapshot(cache, snapshotHash, snapshotHeight);
    return;
  }
  let oldTipIsAncestor = true;
  if (cache.snapshotHash && cache.snapshotHash !== snapshotHash) {
    oldTipIsAncestor = false;
    try {
      oldTipIsAncestor = (await source.asyncCall<string>('getblockhash', [cache.snapshotHeight])) === cache.snapshotHash;
    } catch {
      oldTipIsAncestor = false;
    }
  }
  changeEvidenceSnapshot(cache, snapshotHash, snapshotHeight, oldTipIsAncestor);
  if (cache.complete && cache.snapshotHash === snapshotHash) return;
  const Network = require('@bitpay-labs/bitcore-lib-btg').Networks;
  const workerNetwork = Network.createNotarynet(config.notarynetChallenge || '51');
  for (let page = 0; page < PAGES_PER_REFRESH && !cache.complete; page++) {
    const args: any[] = [cache.cursorHeight, cache.cursorOffset, PAGE_SIZE, snapshotHash];
    let feed: any;
    try {
      feed = await source.asyncCall<any>('getnotarizationfeed', args);
    } catch (error: any) {
      if (!/snapshot mismatch/i.test(String(error?.message || ''))) throw error;
      const latest = await source.asyncCall<any>('getnotarizationstatus', []);
      validateIdentity(latest, expected);
      const latestHash = validHash(latest.snapshot.indexed_tip, 'snapshot hash');
      const latestHeight = latest.snapshot.indexed_height;
      let oldTipIsAncestor = false;
      if (cache.snapshotHash) {
        try { oldTipIsAncestor = (await source.asyncCall<string>('getblockhash', [cache.snapshotHeight])) === cache.snapshotHash; } catch { oldTipIsAncestor = false; }
      }
      if (!oldTipIsAncestor) {
        resetEvidenceCache(cache);
      }
      const latestSnapshotHeight = latestHeight === -1 && latest.status === 'index_not_ready'
        ? 0 : uint32(latestHeight, 'snapshot height');
      changeEvidenceSnapshot(cache, latestHash, latestSnapshotHeight, oldTipIsAncestor);
      return;
    }
    validateIdentity(feed, expected);
    if (!isNotarynetSnapshotReady(feed) || feed.snapshot?.indexed_tip !== snapshotHash ||
        safeInteger(feed.snapshot?.indexed_height, 'feed snapshot height') !== snapshotHeight ||
        !Array.isArray(feed.events) || feed.events.length > PAGE_SIZE || typeof feed.done !== 'boolean') {
      throw new Error('Notarynet feed snapshot changed during refresh');
    }
    const scannedBlocks = safeInteger(feed.scanned_blocks, 'scanned block count');
    validateEvidenceFeedBounds({
      startHeight: args[0], nextHeight: safeInteger(feed.next_height, 'feed cursor height'),
      nextOffset: safeInteger(feed.next_offset, 'feed cursor offset'), snapshotHeight,
      scannedBlocks, eventCount: feed.events.length, done: feed.done
    });
    let previousNotaryHeight = args[0];
    const lastScannedHeight = feed.next_height - (feed.next_offset === 0 ? 1 : 0);
    for (const raw of feed.events) {
      const record = validateEvent(raw, snapshotHeight, workerNetwork);
      if (record.notaryHeight < previousNotaryHeight || record.notaryHeight > lastScannedHeight) {
        throw new Error('Notarynet feed event is outside its scanned range or inclusion order');
      }
      previousNotaryHeight = record.notaryHeight;
      record.eventOrder = cache.nextEventOrder++;
      insertEvidence(cache, record, MAX_RECORDS);
    }
    const nextHeight = safeInteger(feed.next_height, 'feed cursor height');
    const nextOffset = safeInteger(feed.next_offset, 'feed cursor offset');
    advanceEvidenceCursor(cache, nextHeight, nextOffset, feed.done, args[0], args[1], snapshotHeight);
  }
  commitEvidenceSnapshot(cache, snapshotHash, snapshotHeight);
}
function apiRecord(record: Evidence, snapshotHeight: number) {
  return {
    hash: record.hash, previousHash: record.previousHash, height: record.height,
    notaryHash: record.notaryHash, notaryHeight: record.notaryHeight,
    txid: record.txid, vout: record.vout, depth: snapshotHeight - record.notaryHeight + 1,
    weight: evidenceWeight(snapshotHeight, record.notaryHeight)
  };
}
function response(cache: Cache, query: any) {
  if (!cache.complete) {
    const chainOffset = query.chainOffset === undefined ? 0 : Number(query.chainOffset);
    if (!Number.isSafeInteger(chainOffset) || chainOffset < 0) throw new Error('Invalid chainOffset');
    return { statusCode: 503, body: {
      apiVersion: 1, status: 'syncing',
      network: { chain: 'notarynet', genesisHash: cache.genesis, challengeHash: cache.challenge },
      snapshot: { hash: cache.snapshotHash, height: cache.snapshotHeight }, validation: 'intrinsic-pow', weightingPower: 2,
      progress: { nextHeight: cache.cursorHeight, nextOffset: cache.cursorOffset },
      chains: [], totalChains: 0, chainOffset, selectedChain: null, notes: [], lookup: null
    }};
  }
  const byHash = cache.records;
  const anchor = query.chain !== undefined ? byHash.get(query.chain) : undefined;
  if (query.chain !== undefined && !anchor) {
    return { statusCode: 404, body: { error: 'Unknown notarynet chain anchor' } };
  }
  const metadata = new Map<string, { noteCount: number; historyComplete: boolean }>();
  const getMetadata = (start: Evidence) => {
    const existing = metadata.get(start.hash);
    if (existing) return existing;
    const path: Evidence[] = [];
    let cursor: Evidence | undefined = start;
    while (cursor && !metadata.has(cursor.hash)) {
      path.push(cursor);
      if (cursor.height === 0 || (cursor.height === 1 && cursor.previousHash === GENESIS)) {
        metadata.set(cursor.hash, { noteCount: 1, historyComplete: true });
        path.pop();
        break;
      }
      const parent = byHash.get(cursor.previousHash);
      if (!parent || parent.height + 1 !== cursor.height) {
        metadata.set(cursor.hash, { noteCount: 1, historyComplete: false });
        path.pop();
        break;
      }
      cursor = parent;
    }
    while (path.length) {
      const item = path.pop()!;
      const parent = metadata.get(item.previousHash);
      metadata.set(item.hash, {
        noteCount: (parent?.noteCount || 0) + 1,
        historyComplete: parent?.historyComplete || false
      });
    }
    return metadata.get(start.hash)!;
  };
  const chains = branchTips(byHash).map(tip => ({ tip, ...getMetadata(tip) }));
  const chainOffset = query.chainOffset;
  const selected = anchor ? { tip: anchor, ...getMetadata(anchor) } : chains[0];
  let lookup: any = null;
  if (query.hash !== undefined) {
    const record = byHash.get(query.hash);
    lookup = record ? { status: 'found', height: record.height, block: apiRecord(record, cache.snapshotHeight) } : { status: 'not_found' };
  } else if (query.height !== undefined) {
    const height = query.height;
    if (!selected) lookup = { status: 'not_found', height };
    else {
      const result = findBranchHeight(byHash, selected.tip.hash, height);
      lookup = result.status === 'found'
        ? { status: 'found', height, block: apiRecord(result.record, cache.snapshotHeight) }
        : { status: result.status, height };
    }
  }
  const exposedChains = chains.slice(chainOffset, chainOffset + 50).map(branch => ({
    tipHash: branch.tip.hash, tipHeight: branch.tip.height, noteCount: branch.noteCount,
    historyComplete: branch.historyComplete
  }));
  const selectedNotes: Evidence[] = [];
  let cursor = selected?.tip;
  const selectedNoteLimit = selected ? Math.max(50, selected.noteCount) : 0;
  while (cursor && selectedNotes.length < selectedNoteLimit) {
    selectedNotes.push(cursor);
    if (cursor.height === 0 || (cursor.height === 1 && cursor.previousHash === GENESIS)) break;
    const parent = byHash.get(cursor.previousHash);
    if (!parent || parent.height + 1 !== cursor.height) break;
    cursor = parent;
  }
  const notes = selected ? selectedNotes.sort((a, b) => b.notaryHeight - a.notaryHeight || b.eventOrder - a.eventOrder)
    .slice(0, 50).map(record => apiRecord(record, cache.snapshotHeight)) : [];
  return { statusCode: 200, body: {
    apiVersion: 1, status: 'ready',
    network: { chain: 'notarynet', genesisHash: cache.genesis, challengeHash: cache.challenge },
    snapshot: { hash: cache.snapshotHash, height: cache.snapshotHeight },
    validation: 'intrinsic-pow', weightingPower: 2,
    chains: exposedChains, totalChains: chains.length, chainOffset,
    selectedChain: selected ? { tipHash: selected.tip.hash, tipHeight: selected.tip.height,
      noteCount: selected.noteCount, historyComplete: selected.historyComplete } : null,
    notes, lookup
  }};
}

function parseQuery(raw: any): { chain?: string; height?: number; hash?: string; chainOffset: number } | undefined {
  const read = (name: string): string | undefined => {
    const value = raw[name];
    if (value === undefined) return undefined;
    if (typeof value !== 'string' || value.length === 0) throw new Error(`Invalid ${name}`);
    return value;
  };
  try {
    const chain = read('chain');
    const heightValue = read('height');
    const hashValue = read('hash');
    const offsetValue = read('chainOffset');
    if (heightValue !== undefined && hashValue !== undefined) return undefined;
    if (chain !== undefined && !HASH.test(chain)) return undefined;
    if (hashValue !== undefined && !HASH.test(hashValue)) return undefined;
    const height = heightValue === undefined ? undefined : Number(heightValue);
    const chainOffset = offsetValue === undefined ? 0 : Number(offsetValue);
    if (heightValue !== undefined && (!/^\d+$/.test(heightValue) || !Number.isSafeInteger(height) || height! > 0xffffffff)) return undefined;
    if (offsetValue !== undefined && (!/^\d+$/.test(offsetValue) || !Number.isSafeInteger(chainOffset) || chainOffset < 0)) return undefined;
    return { chain: chain?.toLowerCase(), height, hash: hashValue?.toLowerCase(), chainOffset };
  } catch {
    return undefined;
  }
}

router.get('/', async (req: Request, res: Response) => {
  if (req.params.chain !== 'BTG' || req.params.network !== 'notarynet') {
    return res.status(404).json({ error: 'Notarynet evidence is only available on the notarynet network' });
  }
  const query = parseQuery(req.query);
  if (!query) {
    return res.status(400).json({ error: 'Invalid or mutually exclusive lookup parameters' });
  }
  let config: any;
  let expectedChallenge: string;
  try {
    config = Config.chainConfig({ chain: 'BTG', network: req.params.network });
    expectedChallenge = configChallenge(config).hash;
  } catch {
    return res.status(503).json({ error: 'Notarynet evidence is temporarily unavailable; retry shortly' });
  }
  let cache = caches.get(req.params.network);
  try {
    if (!cache) { cache = emptyCache(GENESIS, expectedChallenge); caches.set(req.params.network, cache); }
    if (!cache.refresh) {
      const work = updateEvidence(req.params.network).finally(() => {
        const current = caches.get(req.params.network); if (current) current.refresh = undefined;
      });
      cache.refresh = work;
    }
    await cache.refresh;
  } catch (error: any) {
    const cache = caches.get(req.params.network);
    if (cache) {
      resetEvidenceCache(cache);
      cache.snapshotHash = '';
    }
    if (error?.message === 'Notarization evidence cache limit reached; full history is unavailable') {
      return res.status(503).json({ error: error.message });
    }
    return res.status(503).json({ error: 'Notarynet evidence is temporarily unavailable; retry shortly' });
  }
  if (!cache || cache.genesis !== GENESIS || cache.challenge !== expectedChallenge) {
    return res.status(503).json({ error: 'Notarynet RPC identity is unavailable or mismatched' });
  }
  const result = response(cache, query);
  return res.status(result.statusCode).json(result.body);
});

export const notarizationsRoute = { router, path: '/notarizations' };
