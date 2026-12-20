# Bitcoin Gold peer messages

`@bitpay-labs/bitcore-p2p-btg` is a private workspace package at
`11.6.0-btg.2`. It uses the sibling [BTG library](../bitcore-lib-btg/README.md)
through a file dependency. The BitPay base is `20bca1a`, the historical BTG
donor is `0474a3a` and the first-address argument check incorporates
BitPay `4c4fc8e58`. The package propagates the selected network to ordinary
blocks, headers and filtered blocks.

From the [monorepo root](../../README.md) on Linux with Node 22.23.4, install
the sibling first. The example parses a captured header without contacting peers.

```sh
(cd packages/bitcore-lib-btg && npm ci --ignore-scripts --no-audit)
cd packages/bitcore-p2p-btg
npm ci --ignore-scripts --no-audit
npm test
node -e "const n = require('@bitpay-labs/bitcore-lib-btg').Networks.testnet3; const m = new (require('.').Messages)({network:n}); const h = require('fs').readFileSync('test/data/btg-history/testnet-v3-height-14300.hex', 'utf8').trim(); console.log(m.Headers.fromBuffer(Buffer.from('01'+h+'00','hex')).headers[0].hash)"
```

The ID starts with `0004171c096c6a77`. See the [fixture notes](test/data/btg-history/README.md).
The recursive tests cover packet framing and BTG history. Live local tests
use trusted Core peers. For private notarynet, derive the network with
`Networks.createNotarynet(challengeHex)` and verify the RPC identity before
connecting. Full public Testnet3 synchronization remains unqualified.

## Contributing

See [CONTRIBUTING.md](https://github.com/bitpay/bitcore/blob/master/CONTRIBUTING.md) on the main bitcore repo for information about how to contribute.

## License

Code released under [the MIT license](https://github.com/bitpay/bitcore/blob/master/LICENSE).

Copyright 2013-2019 BitPay, Inc. Bitcore is a trademark maintained by BitPay, Inc.
