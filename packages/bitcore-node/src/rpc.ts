import * as http from 'node:http';
import * as https from 'node:https';
import { LoggifyClass } from './decorators/Loggify';

type CallbackType = (err: any, data?: any) => any;

const DEFAULT_RPC_TIMEOUT_MS = 60_000;
const MAX_RPC_RESPONSE_BYTES = 64 * 1024 * 1024;

@LoggifyClass
export class RPC {
  constructor(
    private username: string,
    private password: string,
    private host: string,
    private port: number | string,
    private protocol: string = 'http',
    private timeoutMs = DEFAULT_RPC_TIMEOUT_MS,
    private maxResponseBytes = MAX_RPC_RESPONSE_BYTES
  ) {}

  public callMethod(method: string, params: any, callback: CallbackType, walletName?: string) {
    this.request(method, params, walletName).then(
      data => callback(null, data),
      error => callback(error)
    );
  }

  private async request(method: string, params: any, walletName?: string): Promise<unknown> {
    if (this.protocol !== 'http' && this.protocol !== 'https') {
      throw new Error('Unsupported Core RPC protocol');
    }
    const transport = this.protocol === 'https' ? https : http;
    const body = JSON.stringify({ jsonrpc: '1.0', id: Date.now(), method, params });
    let deadline: NodeJS.Timeout | undefined;
    try {
      return await new Promise((resolve, reject) => {
        const req = transport.request({
          // Credentials are passed as an Authorization header, never in a URL.
          hostname: this.host.replace(/^\[(.*)\]$/, '$1'),
          port: this.port,
          path: walletName ? '/wallet/' + encodeURIComponent(walletName) : '/',
          auth: this.username ? `${this.username}:${this.password}` : undefined,
          method: 'POST',
          headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }
        }, res => {
          const status = res.statusCode || 0;
          // A configured Core endpoint must never redirect the RPC or its credentials.
          if (status >= 300 && status < 400) {
            reject(new Error(`Core RPC rejected HTTP redirect (${status})`));
            res.destroy();
            return;
          }
          const oversized = () => {
            reject(new Error('Core RPC response exceeds size limit'));
            res.destroy();
          };
          res.once('error', () => reject(new Error('Core RPC response interrupted')));
          if (Number(res.headers['content-length']) > this.maxResponseBytes) {
            oversized();
            return;
          }
          const chunks: Buffer[] = [];
          let bytes = 0;
          res.on('data', (chunk: Buffer) => {
            bytes += chunk.length;
            if (bytes > this.maxResponseBytes) {
              oversized();
            } else {
              chunks.push(chunk);
            }
          });
          res.once('end', () => {
            let result: any;
            try {
              result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            } catch {
              reject(new Error(`Invalid Core RPC response (HTTP ${status})`));
              return;
            }
            if (Number.isInteger(result?.error?.code) && typeof result.error.message === 'string') {
              // Core uses HTTP 500 for many valid JSON-RPC error envelopes.
              reject({ code: result.error.code, message: result.error.message });
            } else if (status >= 200 && status < 300 && result?.error == null &&
                       result && Object.prototype.hasOwnProperty.call(result, 'result')) {
              resolve(result.result);
            } else {
              reject(new Error(`Invalid Core RPC response (HTTP ${status})`));
            }
          });
        });
        req.once('error', error => reject(error));
        deadline = setTimeout(() => {
          reject(new Error('Core RPC timed out'));
          req.destroy();
        }, this.timeoutMs).unref();
        req.end(body);
      });
    } finally {
      clearTimeout(deadline);
    }
  }

  async asyncCall<T>(method: string, params: any[], walletName?: string) {
    return new Promise<T>((resolve, reject) => {
      this.callMethod(method, params, (err, data) => {
        if (err) {
          return reject(err);
        }
        return resolve(data);
      }, walletName);
    });
  }

  async getChainTip() {
    const tips = await this.asyncCall<{
      height: number;
      hash: string;
      branchlen: number;
      status: string;
    }>('getchaintips', []);
    return tips[0];
  }

  getBestBlockHash() {
    return this.asyncCall('getbestblockhash', []);
  }

  getBlockHeight() {
    return this.asyncCall('getblockcount', []);
  }

  getBlock(hash: string, verbosity: number) {
    return this.asyncCall<RPCBlock<RPCTransaction>>('getblock', [hash, verbosity]);
  }

  getBlockHash(height: number) {
    return this.asyncCall<string>('getblockhash', [height]);
  }

  async getBlockByHeight(height: number, verbosity: number) {
    const hash = await this.getBlockHash(height);
    return this.getBlock(hash, verbosity);
  }

  getTransaction(txid: string) {
    return this.asyncCall<RPCTransaction>('getrawtransaction', [txid, true]);
  }

  sendTransaction(rawTx: string | Array<string>) {
    const txs = typeof rawTx === 'string' ? [rawTx] : rawTx;
    return this.asyncCall<string>('sendrawtransaction', txs);
  }

  decodeScript(hex: string) {
    return this.asyncCall('decodescript', [hex]);
  }

  getWalletAddresses(account: string) {
    return this.asyncCall('getaddressesbyaccount', [account]);
  }

  async getEstimateSmartFee(target: number, mode?: string) {
    const args: any[] = [target];
    if (mode) {
      args.push(mode);
    }
    return this.asyncCall('estimatesmartfee', args);
  }

  async getEstimateFee() {
    return this.asyncCall('estimatefee', []);
  }
}

@LoggifyClass
export class AsyncRPC {
  private rpc: RPC;
  private walletName: string | undefined;

  constructor(username: string, password: string, host: string, port: number | string, protocol?: string) {
    this.rpc = new RPC(username, password, host, port, protocol);
    this.walletName = process.env.LOADED_MOCHA_OPTS === 'true' ? 'MOCHA_BITCORE_WALLET' : undefined;
  }

  async call<T = any>(method: string, params: any[], walletName?: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.rpc.callMethod(method, params, (err, data) => {
        if (err) {
          return reject(err);
        }
        return resolve(data);
      }, walletName);
    });
  }

  async setWallet(walletName?: string) {
    if (!this.walletName && !walletName) {
      throw new Error('No wallet name specified');
    }
    if (this.walletName == walletName) {
      return;
    }

    walletName = walletName || this.walletName;
    try {
      await this.call('createwallet', [walletName]);
    } catch (err: any) {
      if (!err.message.includes('already exists')) {
        throw err;
      }
    }
    this.walletName = walletName;
  }

  async block(hash: string): Promise<RPCBlock<string>> {
    return (await this.call('getblock', [hash, 1])) as RPCBlock<string>;
  }

  async verbose_block(hash: string): Promise<RPCBlock<RPCTransaction>> {
    return (await this.call('getblock', [hash, 2])) as RPCBlock<RPCTransaction>;
  }

  async getnewaddress(account: string): Promise<string> {
    await this.setWallet();
    return (await this.call('getnewaddress', [account], this.walletName)) as string;
  }

  async signrawtx(txs: string): Promise<any> {
    await this.setWallet();

    try {
      const ret = await this.call('signrawtransactionwithwallet', [txs], this.walletName);
      return ret;
    } catch (e: any) {
      if (!e.code || e.code != -32601) return Promise.reject(e);
      return await this.call('signrawtransaction', [txs]);
    }
  }

  async transaction(txid: string, block?: string): Promise<RPCTransaction> {
    const args = [txid, true];
    if (block) {
      args.push(block);
    }
    return (await this.call('getrawtransaction', args)) as RPCTransaction;
  }

  async sendtoaddress(address: string, value: string | number) {
    await this.setWallet();
    return this.call<string>('sendtoaddress', [address, value], this.walletName);
  }
}

export interface RPCBlock<T> {
  hash: string;
  confirmations: number;
  size: number;
  strippedsize: number;
  weight: number;
  height: number;
  version: number;
  versionHex: string;
  merkleroot: string;
  tx: T[];
  time: number;
  mediantime: number;
  nonce: number;
  bits: string;
  difficulty: number;
  chainwork: string;
  previousblockhash: string;
  nextblockhash: string;
}

export interface RPCTransaction {
  in_active_chain: boolean;
  hex: string;
  txid: string;
  hash: string;
  strippedsize: number;
  size: number;
  vsize: number;
  version: number;
  locktime: number;
  vin: {
    txid: string;
    vout: number;
    scriptSig: {
      asm: string;
      hex: string;
    };
    sequence: number;
    txinwitness: string[];
  }[];
  vout: {
    value: number;
    n: number;
    scriptPubKey: {
      asm: string;
      hex: string;
      reqSigs: number;
      type: string;
      addresses: string[];
    };
  }[];
  blockhash: string;
  confirmations: number;
  time: number;
  blocktime: number;
}
