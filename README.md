# Bitcore Monorepo

## BTG contributor and upstream credit

Edward Iskra ([MentalNomad](https://github.com/MentalNomad)) is the contributor of this Bitcoin Gold adaptation and source snapshot. GPT Astra performed substantial coding work on the BTG changes. The bulk of the code was forked from [BitPay’s Bitcore](https://github.com/bitpay/bitcore), whose authors retain credit for their work. Upstream copyright and licensing notices are retained; see [LICENSE](LICENSE). This snapshot was prepared on 2026-12-19 and is not an official upstream or Bitcoin Gold release.

## Bitcoin Gold explorer candidate

This branch builds a private BTG explorer on BitPay 11.6.0 (`20bca1a`).
It includes selected [11.11.10](https://github.com/bitpay/bitcore/tree/4c4fc8e5813608c27d4657c8f5c0da38545fe32b)
fixes. The full upstream upgrade would change the Node requirement and
overlap local storage, networking and dependency changes. Use this checkout
with Docker on Linux AMD64. The general BitPay instructions below describe
the upstream products.

From this directory, run the three independent targets. The test target
exercises the [BTG library](packages/bitcore-lib-btg/README.md),
[BTG P2P](packages/bitcore-p2p-btg/README.md) and backend. The Insight target
tests and builds the UI. The runtime target packages the BTG-only API.

```sh
docker build --target test -f Dockerfile.btg .
docker build --target insight --build-arg BTG_INSIGHT_NETWORK=notarynet -f Dockerfile.btg .
docker build --target runtime -f Dockerfile.btg .
```

The pinned build uses Node 22.23.4. The [runtime](packages/bitcore-node/README.md)
is `11.6.0-btg.4` and [Insight](packages/insight/README.md) identifies as
`10.0.11-btg.4`. In the paired explorer repository, use the Linux commands
in its README for local Core, MongoDB and HTTP lifecycle tests. Qualification
covers synthetic regtest, Testnet3 genesis and a private notarynet fixture.
Public synchronization, real funds and production deployment are outside
that scope.

  <p align="center">
  <img alt="npm" src="https://img.shields.io/npm/v/bitcore-lib">
  <img alt="GitHub commit activity" src="https://img.shields.io/github/commit-activity/m/bitpay/bitcore">
  <a href="https://opensource.org/licenses/MIT/" target="_blank"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-blue.svg" style="display: inherit;"/></a>
  <a href="https://github.com/bitpay/bitcore/graphs/contributors"> 
    <img alt="GitHub contributors" src="https://img.shields.io/github/contributors/bitpay/bitcore">
  </a>
  <br>
 <img src="https://circleci.com/gh/bitpay/bitcore.svg?style=shield" alt="master build">
</p>
  
**Infrastructure to build Bitcoin and blockchain-based applications for the next generation of financial technology.**

## Applications

- [Bitcore Node](packages/bitcore-node) - A standardized API to interact with multiple blockchain networks
- [Bitcore Wallet Client](packages/bitcore-wallet-client) - A client for Bitcore Wallet Service
- [Bitcore Wallet Service](packages/bitcore-wallet-service) - A coordination service for multisig wallets
- [Bitcore CLI](packages/bitcore-cli) - A command line interface for using BWS and BWC
- [Insight](packages/insight) - A blockchain explorer web user interface

## Libraries

- [Bitcore Lib](packages/bitcore-lib) - A powerful JavaScript library for Bitcoin
- [Bitcore Lib Cash](packages/bitcore-lib-cash) - A powerful JavaScript library for Bitcoin Cash
- [Bitcore Lib Doge](packages/bitcore-lib-doge) - A powerful JavaScript library for Dogecoin
- [Bitcore Lib Litecoin](packages/bitcore-lib-ltc) - A powerful JavaScript library for Litecoin
- [Bitcore Mnemonic](packages/bitcore-mnemonic) - Implements mnemonic code for generating deterministic keys
- [Bitcore P2P](packages/bitcore-p2p) - The peer-to-peer networking protocol for Bitcoin
- [Bitcore P2P Cash](packages/bitcore-p2p-cash) - The peer-to-peer networking protocol for Bitcoin Cash
- [Bitcore P2P Doge](packages/bitcore-p2p-doge) **DEPRECATED**[^1] - The peer-to-peer networking protocol for Dogecoin
- [Crypto Wallet Core](packages/crypto-wallet-core) - A coin-agnostic wallet library for creating transactions, signing, and address derivation
- [Crypto RPC](packages/crypto-rpc) - A library for connecting to blockchains' RPC interfaces

## Extras

- [Bitcore Build](packages/bitcore-build) - A helper to add tasks to gulp
- [Bitcore Client](packages/bitcore-client) - A helper to create a wallet using the bitcore-node infrastructure
- [Bitpay/Bitpay App](https://github.com/bitpay/bitpay-app) - An easy-to-use, multiplatform, multisignature, secure wallet for bitcoin, ethereum, and more


## Versioning

This repo follows the even-odd versioning convention. Major versions that are even (e.g. v8.x.x) are `stable` releases, odd are `beta` releases (e.g. v9.x.x). Beta versions may contain breaking changes or major feature additions that are still in testing.

## Contributing

See [CONTRIBUTING.md](https://github.com/bitpay/bitcore/blob/master/CONTRIBUTING.md) on the main bitcore repo for information about how to contribute.

## License

Code released under [the MIT license](https://github.com/bitpay/bitcore/blob/master/LICENSE).

Copyright 2013-2025 BitPay, Inc. Bitcore is a trademark maintained by BitPay, Inc.

[^1]: The Bitcore P2P Doge library is no longer maintained as all the core functionality is contained in Bitcore P2P

## Backup scope

Code snapshot of reviewed revision 4d6cec4d976307d8f86cb2f97334a7db5d3448e2. This export deliberately omits workflow definitions, internal review records, private deployment settings, runtime data and some synthetic secret-bearing fixtures. Original source lineage stays in the authoritative development checkout; this supplemental root commit is for reconstruction, not for merging as upstream history. Candidate qualification is not production readiness.
