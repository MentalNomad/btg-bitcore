# Bitcoin Gold transaction and header library

`@bitpay-labs/bitcore-lib-btg` is a private workspace package at
`11.6.0-btg.2`. It combines BitPay `20bca1a` with BTG donor `0474a3a`
and backports signing coordinate normalization and transaction DER
decoding from BitPay `4c4fc8e58`. Use the local package in this checkout.
The unscoped npm package and BitPay's BTC package are different products.

From the [monorepo root](../../README.md) on Linux with Node 22.23.4,
run the curated tests and read a public Testnet3 header offline.

```sh
cd packages/bitcore-lib-btg
npm ci --ignore-scripts --no-audit
npm test
node -e "const h = require('fs').readFileSync('test/data/btg-history/testnet-v3-height-14300.hex', 'utf8').trim(); console.log(require('.').BlockHeader.fromString(h, {network:'testnet3', height:14300}).id)"
```

The expected ID starts with `0004171c096c6a77`. Always specify the
network and known block height for historical headers. The hash projection
changes at the network's fork. `validProofOfWork()` checks the hash against
the target. Core remains responsible for Equihash and consensus validation.

[The test selection](.mocharc.btg.json) covers BTG addresses, historical
headers and ForkID 79 vectors. Signing requires the spent output amount
and the ForkID flag. The explorer integration uses synthetic regtest funds.
This is a local explorer dependency with no production wallet qualification.
The inherited Bitcoin documentation describes upstream APIs and examples.

## Contributing

See [CONTRIBUTING.md](https://github.com/bitpay/bitcore/blob/master/CONTRIBUTING.md) on the main bitcore repo for information about how to contribute.

## License

Code released under [the MIT license](https://github.com/bitpay/bitcore/blob/master/LICENSE).

Copyright 2013-2022 BitPay, Inc. Bitcore is a trademark maintained by BitPay, Inc.
