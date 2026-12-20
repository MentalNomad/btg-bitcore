import { expect } from 'chai';
import { getTransactionSize } from '../../../src/models/transaction';

describe('BTG transaction size', function() {
  it('uses virtual size for BTG fee-rate semantics', function() {
    const tx = { vsize: 110, toBuffer: () => Buffer.alloc(191) } as any;
    expect(getTransactionSize('BTG', tx)).to.equal(110);
  });

  it('preserves serialized-size behavior for other chains', function() {
    const tx = { vsize: 110, toBuffer: () => Buffer.alloc(191) } as any;
    expect(getTransactionSize('BTC', tx)).to.equal(191);
  });
});
