import { btgOnly } from '../deployment-profile';
import { Libs } from '../providers/libs';

export function validateAddress(chain: string, network: string, address: string): boolean {
  try {
    if (chain === 'BTG') {
      return !!Libs.get(chain)?.lib?.Address?.isValid(address, network);
    }
    if (btgOnly) {
      return false;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Validation } = require('@bitpay-labs/crypto-wallet-core') as typeof import('@bitpay-labs/crypto-wallet-core');
    return !!Validation.validateAddress(chain, network, address);
  } catch {
    return false;
  }
}
