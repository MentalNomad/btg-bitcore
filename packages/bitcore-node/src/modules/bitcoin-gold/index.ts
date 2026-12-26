import { BaseModule } from '..';
import { BTGStateProvider } from '../../providers/chain-state/btg/btg';
import { IUtxoNetworkConfig } from '../../types/Config';
import { VerificationPeer } from '../bitcoin/VerificationPeer';
import { BitcoinP2PWorker } from '../bitcoin/p2p';

export default class BitcoinGoldModule extends BaseModule {
  constructor(services: BaseModule['bitcoreServices'], chain: string, network: string, _config: IUtxoNetworkConfig) {
    super(services);
    services.Libs.register(chain, '@bitpay-labs/bitcore-lib-btg', '@bitpay-labs/bitcore-p2p-btg');
    services.P2P.register(chain, network, BitcoinP2PWorker);
    services.CSP.registerService(chain, network, new BTGStateProvider());
    services.Verification.register(chain, network, VerificationPeer);
  }
}
