import { expect } from 'chai';
import { buildMongoConnection } from '../../../src/services/storage';
import { unitAfterHelper, unitBeforeHelper } from '../../helpers/unit';

describe('Storage Service', function() {
  before(unitBeforeHelper);
  after(unitAfterHelper);

  it('should have a test which runs', function() {
    expect(true).to.equal(true);
  });

  it('keeps configured MongoDB credentials out of the connection URL', function() {
    const connection = buildMongoConnection({
      dbHost: '127.0.0.1',
      dbPort: '27027',
      dbName: 'bitcore-btg',
      dbUser: 'sentinel-user',
      dbPass: 'sentinel-password',
      maxPoolSize: 4
    });

    expect(connection.url).to.equal('mongodb://127.0.0.1:27027/bitcore-btg');
    expect(connection.url).not.to.contain('sentinel-user');
    expect(connection.url).not.to.contain('sentinel-password');
    expect(connection.clientOptions.auth).to.deep.equal({
      username: 'sentinel-user',
      password: 'sentinel-password'
    });
    expect(connection.clientOptions.maxPoolSize).to.equal(4);
    expect(connection.clientOptions.socketTimeoutMS).to.equal(3600000);
  });
});
