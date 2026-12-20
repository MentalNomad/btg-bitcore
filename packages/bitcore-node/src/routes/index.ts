import cors from 'cors';
import express from 'express';
import config from '../config';
import { btgOnly } from '../deployment-profile';
import { Config } from '../services/config';
import * as apiRoutes from './api';
import { CacheMiddleware, CacheTimes, LogMiddleware, RateLimiter } from './middleware';
import { statusRoute } from './status';
import type { Request, Response } from 'express';

const app = express();

const bodyLimit = 100 * 1024 * 1024; // 100 MB
app.use(
  express.json({
    limit: bodyLimit
  })
);
app.use(
  express.raw({
    limit: bodyLimit
  })
);
const chains = Config.chains();
const networks = new Map<string, Set<string>>();
for (const chain of chains) {
  networks.set(chain, new Set(Object.keys(config.chains[chain])));
}

function bootstrapApiRoutes() {
  const router = express.Router({
    mergeParams: true
  });
  for (const route of Object.values<{ path: string; router: express.Router }>(apiRoutes)) {
    router.use(route.path, route.router);
  }
  if (!btgOnly) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { walletRoute } = require('./api/wallet') as typeof import('./api/wallet');
    router.use(walletRoute.path, walletRoute.router);
  }

  return router;
}

app.use(cors());
app.use(LogMiddleware());
app.use(CacheMiddleware(CacheTimes.Second, CacheTimes.Second));
app.use(RateLimiter('GLOBAL', 10, 200, 4000));
app.use('/api' + statusRoute.path, statusRoute.router);
// Change aliased chain and network params
app.param(['chain', 'network'], (req: Request, _: Response, next: any) => {
  const { chain: beforeChain, network: beforeNetwork } = req.params;
  const { chain, network } = Config.aliasFor({ chain: beforeChain, network: beforeNetwork });
  req.params.chain = chain;
  req.params.network = network;
  next();
});
app.use('/api/:chain/:network', (req: Request, resp: Response, next: any) => {
  const { chain, network } = req.params;

  const hasChain = chains.includes(chain as string);
  if (chain && !hasChain) {
    return resp.status(500).type('text/plain').send(`This node is not configured for the chain ${chain}`);
  }
  if (network && !networks.get(chain as string)?.has(network as string)) {
    return resp.status(500).type('text/plain').send(`This node is not configured for the network ${network} on chain ${chain}`);
  }
  return next();
});

app.use('/api/:chain/:network', bootstrapApiRoutes());
if (!btgOnly) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Web3Proxy } = require('./web3') as typeof import('./web3');
  app.use('/web3/:chain/:network', Web3Proxy);
}

export default app;
