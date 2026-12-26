export type NotaryEvidence = {
  hash: string; previousHash: string; height: number; notaryHash: string;
  notaryHeight: number; txid: string; vout: number; depth: number; eventOrder: number;
};
export type NotaryEvidenceCache = {
  genesis: string; challenge: string; snapshotHash: string; snapshotHeight: number;
  cursorHeight: number; cursorOffset: number; complete: boolean;
  records: Map<string, NotaryEvidence>; childHeights: Map<string, number>;
  nextEventOrder: number; refresh?: Promise<void>;
};

export function createEvidenceCache(genesis: string, challenge: string): NotaryEvidenceCache {
  return { genesis, challenge, snapshotHash: '', snapshotHeight: 0, cursorHeight: 0,
    cursorOffset: 0, complete: false, records: new Map(), childHeights: new Map(), nextEventOrder: 0 };
}

export function resetEvidenceCache(cache: NotaryEvidenceCache) {
  cache.records.clear(); cache.childHeights.clear(); cache.cursorHeight = 0;
  cache.cursorOffset = 0; cache.complete = false; cache.nextEventOrder = 0;
}

export function changeEvidenceSnapshot(cache: NotaryEvidenceCache, hash: string, height: number, oldTipIsAncestor: boolean) {
  if (cache.snapshotHash === hash && cache.snapshotHeight !== height) {
    throw new Error('Notarynet snapshot hash changed height');
  }
  if (cache.snapshotHash && cache.snapshotHash !== hash && !oldTipIsAncestor) resetEvidenceCache(cache);
  else if (cache.snapshotHash !== hash) cache.complete = false;
  cache.snapshotHash = hash; cache.snapshotHeight = height;
}

export function commitEvidenceSnapshot(cache: NotaryEvidenceCache, hash: string, height: number) {
  if (cache.snapshotHash === hash && cache.snapshotHeight !== height) {
    throw new Error('Notarynet snapshot hash changed height');
  }
  cache.snapshotHash = hash;
  cache.snapshotHeight = height;
}

export function insertEvidence(cache: NotaryEvidenceCache, record: NotaryEvidence, maxRecords = 100000) {
  const prior = cache.records.get(record.hash);
  if (prior) {
    if (prior.notaryHash !== record.notaryHash || prior.notaryHeight !== record.notaryHeight) {
      throw new Error('Notarynet feed repeated a BTG header with conflicting first inclusion');
    }
    return false;
  }
  const parent = cache.records.get(record.previousHash);
  if (parent && parent.height + 1 !== record.height) throw new Error('Linked BTG evidence headers have inconsistent heights');
  const siblingHeight = cache.childHeights.get(record.previousHash);
  if (siblingHeight !== undefined && record.height !== siblingHeight) throw new Error('Sibling BTG evidence headers have inconsistent heights');
  const childHeight = cache.childHeights.get(record.hash);
  if (childHeight !== undefined && record.height + 1 !== childHeight) throw new Error('Linked BTG evidence headers have inconsistent heights');
  if (cache.records.size >= maxRecords) throw new Error('Notarization evidence cache limit reached; full history is unavailable');
  cache.records.set(record.hash, record);
  cache.childHeights.set(record.previousHash, record.height);
  return true;
}

export function advanceEvidenceCursor(cache: NotaryEvidenceCache, height: number, offset: number, done: boolean, oldHeight: number, oldOffset: number, snapshotHeight: number) {
  if (height < oldHeight || (height === oldHeight && offset < oldOffset)) throw new Error('Notarynet feed cursor regressed');
  if (!done && height === oldHeight && offset === oldOffset) throw new Error('Notarynet feed made no cursor progress');
  if (done && (height !== snapshotHeight + 1 || offset !== 0)) throw new Error('Notarynet feed completed before covering its snapshot');
  if (!done && height > snapshotHeight) throw new Error('Notarynet feed cursor exceeds its snapshot');
  cache.cursorHeight = height; cache.cursorOffset = offset; cache.complete = done;
}

export function validateEvidenceFeedBounds(params: {
  startHeight: number; nextHeight: number; nextOffset: number; snapshotHeight: number;
  scannedBlocks: number; eventCount: number; done: boolean;
}) {
  const { startHeight, nextHeight, nextOffset, snapshotHeight, scannedBlocks, eventCount, done } = params;
  if (eventCount > 100 || scannedBlocks > 1000 || nextOffset > 1000000 || nextHeight > snapshotHeight + 1) {
    throw new Error('Notarynet feed exceeds its response bounds');
  }
  const expectedScannedBlocks = nextHeight - startHeight + (nextOffset > 0 ? 1 : 0);
  if (expectedScannedBlocks < 0 || scannedBlocks !== expectedScannedBlocks) {
    throw new Error('Notarynet feed scan count does not match its cursor progress');
  }
  if (done !== (nextHeight > snapshotHeight && nextOffset === 0)) {
    throw new Error('Notarynet feed completion does not match its snapshot cursor');
  }
}

export function evidenceWeight(snapshotHeight: number, notaryHeight: number) {
  const depth = BigInt(snapshotHeight - notaryHeight + 1);
  return (depth * depth).toString();
}

export function branchTips(records: Map<string, NotaryEvidence>) {
  const parents = new Set(Array.from(records.values()).map(record => record.previousHash));
  return Array.from(records.values()).filter(record => !parents.has(record.hash))
    .sort((a, b) => b.height - a.height || a.hash.localeCompare(b.hash));
}

export function findBranchHeight(records: Map<string, NotaryEvidence>, tipHash: string, height: number) {
  const tip = records.get(tipHash);
  if (!tip || height > tip.height) return { status: 'not_found' as const };
  let cursor: NotaryEvidence | undefined = tip;
  while (cursor && cursor.height >= height) {
    if (cursor.height === height) return { status: 'found' as const, record: cursor };
    if (cursor.height === 0) break;
    const parent = records.get(cursor.previousHash);
    if (!parent || parent.height !== cursor.height - 1) break;
    cursor = parent;
  }
  return { status: 'gap' as const };
}
