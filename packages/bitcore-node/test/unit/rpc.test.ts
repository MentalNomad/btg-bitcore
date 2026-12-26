import { rejects } from 'node:assert/strict';
import { createServer, RequestListener } from 'node:http';
import { AddressInfo } from 'node:net';
import { expect } from 'chai';
import * as sinon from 'sinon';
import { CreateLoggifiedClass, sanitizeLogValue } from '../../src/decorators/Loggify';
import logger from '../../src/logger';
import { RPC } from '../../src/rpc';
import { unitAfterHelper, unitBeforeHelper } from '../helpers/unit';

describe('rpc', function() {
  before(unitBeforeHelper);
  after(unitAfterHelper);

  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  it('does not log constructor arguments in debug wrappers', function() {
    const sentinel = 'rpc-password-sentinel-4f26c3';
    class SensitiveClient {
      constructor(public password: string) {}
    }
    const debug = sandbox.stub(logger, 'debug');
    const Wrapped = CreateLoggifiedClass(SensitiveClient);

    new Wrapped(sentinel);

    expect(debug.called).to.equal(true);
    expect(JSON.stringify(debug.args)).to.not.include(sentinel);
  });

  it('redacts URL userinfo and named secrets from caught errors', function() {
    const sentinel = 'rpc-password-sentinel-9c81a7';
    const sanitized = sanitizeLogValue(
      `request failed at http://rpc-user:${sentinel}@127.0.0.1:19501 password=${sentinel}`
    );

    expect(sanitized).to.not.include(sentinel);
    expect(sanitized).to.include('http://[REDACTED]@127.0.0.1:19501');
    expect(sanitized).to.include('password=[REDACTED]');
  });

  async function withCore(handler: RequestListener, check: (port: number) => Promise<void>) {
    const server = createServer(handler);
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    try {
      await check((server.address() as AddressInfo).port);
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  }

  it('uses Basic authentication and a single escaped wallet path segment, and preserves falsy results', async function() {
    const received: Array<{ url?: string; authorization?: string; body: any }> = [];
    await withCore((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString());
        received.push({ url: req.url, authorization: req.headers.authorization, body });
        res.end(JSON.stringify({ result: body.params[0], error: null, id: body.id }));
      });
    }, async port => {
      const rpc = new RPC('rpc-user', 'test:credential', '127.0.0.1', port);
      for (const result of [0, false, null]) {
        expect(await rpc.asyncCall('test', [result], 'folder/wallet ?')).to.equal(result);
      }
    });
    expect(received).to.have.length(3);
    for (const request of received) {
      expect(request.url).to.equal('/wallet/folder%2Fwallet%20%3F');
      expect(request.authorization).to.equal('Basic ' + Buffer.from('rpc-user:test:credential').toString('base64'));
      expect(request.body).to.include({ jsonrpc: '1.0', method: 'test' });
    }
  });

  it('preserves Core JSON-RPC error codes sent over HTTP 500', async function() {
    await withCore((_req, res) => {
      res.writeHead(500);
      res.end(JSON.stringify({ result: null, error: { code: -22, message: 'TX decode failed' } }));
    }, async port => {
      const rpc = new RPC('', '', '127.0.0.1', port);
      await rejects(rpc.sendTransaction('00'), { code: -22, message: 'TX decode failed' });
    });
  });

  it('does not follow redirects or accept an unsuccessful HTTP response as an RPC result', async function() {
    let requests = 0;
    await withCore((req, res) => {
      requests++;
      if (requests === 1) {
        res.writeHead(307, { location: '/redirected' });
        res.end();
      } else {
        res.writeHead(401);
        res.end(JSON.stringify({ result: req.url, error: null }));
      }
    }, async port => {
      const rpc = new RPC('rpc-user', 'test:credential', '127.0.0.1', port);
      await rejects(rpc.getBlockHeight(), /rejected HTTP redirect/);
      expect(requests).to.equal(1);
      await rejects(rpc.getBlockHeight(), /Invalid Core RPC response \(HTTP 401\)/);
    });
  });

  it('bounds stalled and oversized streaming responses', async function() {
    await withCore((_req, res) => {
      res.writeHead(200);
      res.write('{"result":');
    }, async port => {
      const rpc = new RPC('', '', '127.0.0.1', port, 'http', 200);
      await rejects(rpc.getBlockHeight(), /Core RPC timed out/);
    });
    await withCore((_req, res) => {
      res.write('x'.repeat(32));
      res.end('x'.repeat(33));
    }, async port => {
      const rpc = new RPC('', '', '127.0.0.1', port, 'http', 2_000, 64);
      await rejects(rpc.getBlockHeight(), /response exceeds size limit/);
    });
  });
});
