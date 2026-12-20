import { expect } from 'chai';
import * as http from 'http';
import * as sinon from 'sinon';
import { ApiService } from '../../../src/services/api';

describe('API Service listener', function() {
  let sandbox: sinon.SinonSandbox;

  beforeEach(function() {
    sandbox = sinon.createSandbox();
  });

  afterEach(function() {
    sandbox.restore();
  });

  it('binds the configured loopback host explicitly', async function() {
    const listen = sandbox.stub(http.Server.prototype, 'listen').callsFake(function(this: http.Server, ...args: any[]) {
      const callback = args[args.length - 1];
      if (typeof callback === 'function') {
        callback();
      }
      return this;
    } as any);
    const socketStart = sandbox.stub();
    const api = new ApiService({
      host: '127.0.0.1',
      port: 19255,
      configService: { isDisabled: () => false } as any,
      storageService: { connected: true } as any,
      socketService: { start: socketStart, stop: sandbox.stub().resolves() } as any
    });

    await api.start();

    expect(listen.calledOnce).to.equal(true);
    expect(listen.firstCall.args[0]).to.equal(19255);
    expect(listen.firstCall.args[1]).to.equal('127.0.0.1');
    expect(socketStart.calledOnce).to.equal(true);
  });
});
