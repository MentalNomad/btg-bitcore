import { expect } from 'chai';
import { deriveBitcoinBlockHeight } from '../../../../src/models/block';
import {
  NOTARYNET_CHALLENGE_HASH, NOTARYNET_GENESIS, isNotarynetSnapshotReady,
  notarynetChallengeHash, validateNotarynetRpcIdentity
} from '../../../../src/modules/bitcoin-gold/notarynet';
import {
  advanceEvidenceCursor, branchTips, changeEvidenceSnapshot, createEvidenceCache,
  evidenceWeight, findBranchHeight, insertEvidence, validateEvidenceFeedBounds
} from '../../../../src/modules/bitcoin-gold/notarynet-cache';

const hash = (digit: string) => digit.repeat(64);
const note = (digit: string, parent: string, height: number, notaryHeight: number) => ({
  hash: hash(digit), previousHash: hash(parent), height, notaryHash: hash('f'),
  notaryHeight, txid: hash('e'), vout: 0, depth: 1, eventOrder: 0
});

describe('Notarynet RPC identity and evidence cache', () => {
  it('frames the challenge as a CompactSize vector and pins the default identity', () => {
    expect(notarynetChallengeHash()).to.equal(NOTARYNET_CHALLENGE_HASH);
    expect(notarynetChallengeHash('51aa')).to.equal('53e0107f02cb176a982e32faf6a069f403a13e48529e14ad5bb6bfe40088792c');
    expect(() => notarynetChallengeHash('5')).to.throw('even-length hex script');
  });

  it('accepts source identity while indexing is unready and rejects a wrong challenge or genesis', () => {
    const status = {
      api_version: 1, network: { chain: 'notarynet', genesis_hash: NOTARYNET_GENESIS, challenge_hash: NOTARYNET_CHALLENGE_HASH },
      status: 'index_not_ready', validation: 'intrinsic-pow', history: 'complete-active-chain-when-ready',
      snapshot: { active_tip: hash('a'), active_height: 10, indexed_tip: hash('b'), indexed_height: -1, synced: false }
    };
    expect(() => validateNotarynetRpcIdentity(status, NOTARYNET_CHALLENGE_HASH)).not.to.throw();
    expect(isNotarynetSnapshotReady(status)).to.equal(false);
    expect(() => validateNotarynetRpcIdentity({ ...status, network: { ...status.network, challenge_hash: hash('c') } }, NOTARYNET_CHALLENGE_HASH)).to.throw();
    expect(() => validateNotarynetRpcIdentity({ ...status, network: { ...status.network, genesis_hash: hash('c') } }, NOTARYNET_CHALLENGE_HASH)).to.throw();
    expect(isNotarynetSnapshotReady({ ...status, status: 'ready', snapshot: { ...status.snapshot, active_tip: hash('b'), active_height: 9, synced: true } })).to.equal(false);
    expect(isNotarynetSnapshotReady({ ...status, status: 'ready', snapshot: { ...status.snapshot, active_tip: hash('b'), active_height: 9, indexed_height: 9, synced: true } })).to.equal(true);
  });

  it('retains an append cursor only across a verified ancestor and resets after reorg', () => {
    const cache = createEvidenceCache(NOTARYNET_GENESIS, NOTARYNET_CHALLENGE_HASH);
    cache.snapshotHash = hash('a'); cache.snapshotHeight = 20; cache.cursorHeight = 21; cache.cursorOffset = 4;
    insertEvidence(cache, note('1', '0', 1, 1));
    changeEvidenceSnapshot(cache, hash('b'), 21, true);
    expect(cache.records.size).to.equal(1);
    expect(cache.cursorHeight).to.equal(21);
    expect(cache.cursorOffset).to.equal(4);
    expect(cache.complete).to.equal(false);
    changeEvidenceSnapshot(cache, hash('c'), 18, false);
    expect(cache.records.size).to.equal(0);
    expect(cache.cursorHeight).to.equal(0);
    expect(cache.cursorOffset).to.equal(0);
    expect(() => changeEvidenceSnapshot(cache, hash('c'), 19, true)).to.throw('changed height');
  });

  it('rejects a stalled feed cursor but accepts progress through empty stretches', () => {
    const cache = createEvidenceCache(NOTARYNET_GENESIS, NOTARYNET_CHALLENGE_HASH);
    expect(() => advanceEvidenceCursor(cache, 0, 0, false, 0, 0, 20)).to.throw('no cursor progress');
    expect(() => advanceEvidenceCursor(cache, 3, 0, false, 0, 0, 20)).not.to.throw();
    expect(cache.cursorHeight).to.equal(3);
    expect(() => advanceEvidenceCursor(cache, 3, 0, false, 4, 0, 20)).to.throw('regressed');
    expect(() => advanceEvidenceCursor(cache, 20, 0, true, 3, 0, 20)).to.throw('completed before covering');
    advanceEvidenceCursor(cache, 21, 0, true, 3, 0, 20);
    expect(cache.complete).to.equal(true);
  });

  it('rejects an empty feed page that claims a completed snapshot without scanning its height range', () => {
    expect(() => validateEvidenceFeedBounds({
      startHeight: 0, nextHeight: 5, nextOffset: 0, snapshotHeight: 4,
      scannedBlocks: 1, eventCount: 0, done: true
    })).to.throw('scan count');
    expect(() => validateEvidenceFeedBounds({
      startHeight: 0, nextHeight: 5, nextOffset: 0, snapshotHeight: 4,
      scannedBlocks: 5, eventCount: 0, done: true
    })).not.to.throw();
  });

  it('deduplicates first inclusion and supports out-of-order fork notes, fragments and gaps', () => {
    const cache = createEvidenceCache(NOTARYNET_GENESIS, NOTARYNET_CHALLENGE_HASH);
    const parent = note('1', '0', 1, 3);
    const left = note('2', '1', 2, 4);
    const right = note('3', '1', 2, 5);
    insertEvidence(cache, left);
    expect(() => insertEvidence(cache, { ...right, height: 3 })).to.throw('inconsistent heights');
    expect(cache.records.has(right.hash)).to.equal(false);
    insertEvidence(cache, right);
    insertEvidence(cache, parent);
    expect(insertEvidence(cache, { ...left })).to.equal(false);
    expect(() => insertEvidence(cache, { ...left, notaryHash: hash('d'), notaryHeight: 8 })).to.throw('conflicting first inclusion');
    expect(cache.records.get(hash('2'))?.notaryHeight).to.equal(4);
    expect(branchTips(cache.records).map(tip => tip.hash)).to.deep.equal([hash('2'), hash('3')]);
    expect(findBranchHeight(cache.records, hash('2'), 1)).to.deep.equal({ status: 'found', record: parent });
    expect(findBranchHeight(cache.records, hash('3'), 2)).to.deep.equal({ status: 'found', record: right });
    expect(findBranchHeight(cache.records, hash('2'), 3)).to.deep.equal({ status: 'not_found' });
    const fragment = note('4', '5', 12, 9);
    insertEvidence(cache, fragment);
    expect(findBranchHeight(cache.records, hash('4'), 11)).to.deep.equal({ status: 'gap' });
  });

  it('uses exact decimal strings for weights beyond JavaScript integer precision', () => {
    expect(evidenceWeight(0xffffffff, 0)).to.equal('18446744073709551616');
  });

  it('derives the BTG block height from notarynet activation height 1', () => {
    expect(deriveBitcoinBlockHeight({ chain: 'BTG', network: 'notarynet', initialHeight: 1, header: { height: 1, wireHeight: 1 } as any })).to.equal(1);
    expect(() => deriveBitcoinBlockHeight({ chain: 'BTG', network: 'notarynet', initialHeight: 1, header: { height: 0, wireHeight: 0 } as any })).to.throw('must include its embedded height');
  });
});
