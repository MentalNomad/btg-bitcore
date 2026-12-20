/* eslint-disable @typescript-eslint/no-require-imports */
import { btgOnly } from '../../deployment-profile';

class LibProvider {
  libs: Record<string, { lib: any; p2p: any }> = Object.create(null);

  register(chain: string, lib: string, p2p: string) {
    this.libs[chain] = { lib: require(lib), p2p: require(p2p) };
  }

  get(chain) {
    if (!btgOnly && chain === 'BTC' && !this.libs.BTC) {
      this.libs.BTC = {
        lib: require('@bitpay-labs/crypto-wallet-core').BitcoreLib,
        p2p: require('@bitpay-labs/bitcore-p2p')
      };
    }
    return this.libs[chain];
  }
}

export const Libs = new LibProvider();
