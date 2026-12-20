import { createHash } from 'crypto';
import { RPC } from '../../rpc';
import type { IUtxoNetworkConfig } from '../../types/Config';

export const NOTARYNET_GENESIS = '00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6';
export const NOTARYNET_CHALLENGE_HASH = 'c859b857f45f24c6d4bf1d79993edd4a15877ee272d6dc0f93b479b4bd6fd254';

export function notarynetChallengeHash(scriptHex = '51') {
  if (typeof scriptHex !== 'string' || scriptHex.length % 2 || !/^(?:[0-9a-f]{2})*$/i.test(scriptHex)) {
    throw new Error('notarynetChallenge must be an even-length hex script');
  }
  const script = Buffer.from(scriptHex, 'hex');
  if (script.length === 0 || script.length > 10000) throw new Error('notarynetChallenge must contain 1 to 10000 bytes');
  const prefix = script.length < 0xfd ? Buffer.from([script.length]) : script.length <= 0xffff
    ? Buffer.from([0xfd, script.length & 255, script.length >>> 8]) : null;
  if (!prefix) throw new Error('Configured notarynetChallenge is too large');
  const first = createHash('sha256').update(Buffer.concat([prefix, script])).digest();
  return Buffer.from(createHash('sha256').update(first).digest()).reverse().toString('hex');
}

export function validateNotarynetRpcIdentity(status: any, challengeHash: string) {
  const indexedHeight = status?.snapshot?.indexed_height;
  const indexedHeightValid = Number.isSafeInteger(indexedHeight) &&
    ((indexedHeight >= 0 && indexedHeight <= 0xffffffff) ||
      (status?.status === 'index_not_ready' && indexedHeight === -1));
  if (!status || status.api_version !== 1 || status.network?.chain !== 'notarynet' ||
      status.network?.genesis_hash !== NOTARYNET_GENESIS || status.network?.challenge_hash !== challengeHash ||
      !status.snapshot || !/^[0-9a-f]{64}$/i.test(status.snapshot.indexed_tip || '') ||
      !/^[0-9a-f]{64}$/i.test(status.snapshot.active_tip || '') ||
      !indexedHeightValid || !Number.isSafeInteger(status.snapshot.active_height) ||
      status.snapshot.active_height < 0 || status.snapshot.active_height > 0xffffffff ||
      status.validation !== 'intrinsic-pow' || status.history !== 'complete-active-chain-when-ready' ||
      !['ready', 'index_not_ready'].includes(status.status) || typeof status.snapshot.synced !== 'boolean') {
    throw new Error('Notarynet RPC network identity does not match the configured evidence network');
  }
}

export function isNotarynetSnapshotReady(status: any) {
  return status?.status === 'ready' && status.snapshot?.synced === true &&
    status.snapshot.active_tip === status.snapshot.indexed_tip &&
    status.snapshot.active_height === status.snapshot.indexed_height;
}

export async function assertNotarynetRpcIdentity(config: IUtxoNetworkConfig & { notarynetChallenge?: string }) {
  if (!config.rpc) throw new Error('Notarynet RPC is not configured');
  const rpc = new RPC(config.rpc.username, config.rpc.password, config.rpc.host, config.rpc.port, config.rpc.protocol);
  const status = await rpc.asyncCall<any>('getnotarizationstatus', []);
  validateNotarynetRpcIdentity(status, notarynetChallengeHash(config.notarynetChallenge || '51'));
}
