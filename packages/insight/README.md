# Insight

## Bitcoin Gold UI

This BTG build identifies as `10.0.11-btg.4` on Insight 10.0.11. Run the
[Insight Docker target](../../README.md) for the tests and optimized
bundle. The default network is regtest. The example build selects
notarynet. Serve the generated `packages/insight/build` with an SPA
fallback for `/insight/` and proxy same-origin `/api/` to the BTG API.
The paired explorer fixture uses `integration/Serve-BitcoreInsight.js`.

Open `/insight/BTG/testnet3/blocks` or
`/insight/BTG/notarynet/notarizations`. Choose an observed branch and
enter a height or hash. The page displays the latest 50 first inclusions
and can query older records. Weight is the square of the depth from the
first active inclusion, counting its block as one. Recognition rules are
excluded. Network choices require a corresponding backend. Only Testnet3
genesis and private test chains have been exercised locally.

## Upstream development

**Insight Blockchain Explorer.**

## Get Started
`npm run start` to start dev server
