'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const {createRequire} = require('node:module');
const {tmpdir} = require('node:os');
const path = require('node:path');

const packages = '/opt/bitcore/packages';
const lib = path.join(packages, 'bitcore-lib-btg');
const p2p = path.join(packages, 'bitcore-p2p-btg');
const runtime = path.join(packages, 'bitcore-node/deploy/btg');
const insight = path.join(packages, 'insight');
const reviewedLow = {
  elliptic: ['https://github.com/advisories/GHSA-848j-6mx2-7j84'],
  // Insight only uses hashing/address decoding; its browser crypto polyfill
  // inherits the same advisory through these package edges.
  'browserify-sign': ['elliptic'],
  'create-ecdh': ['elliptic'],
  'crypto-browserify': ['browserify-sign', 'create-ecdh']
};

function audit(cwd) {
  const result = spawnSync('npm', [
    'audit', '--omit=dev', '--json', '--fetch-retries=1', '--fetch-timeout=20000'
  ], {cwd, encoding: 'utf8', timeout: 65_000, maxBuffer: 8 * 1024 * 1024});
  if (result.error) {
    throw result.error;
  }
  const report = JSON.parse(result.stdout);
  assert.ok(report.metadata?.vulnerabilities && report.vulnerabilities && !report.error,
    `No valid npm audit report for ${cwd}: ${result.stderr}`);
  assert.ok(result.status === 0 || result.status === 1, `npm audit failed for ${cwd}`);
  const findings = Object.values(report.vulnerabilities);
  console.log(JSON.stringify({
    package: path.basename(cwd),
    counts: report.metadata.vulnerabilities,
    productionDependencies: report.metadata.dependencies.prod,
    findings
  }));
  for (const finding of findings) {
    // BTG signing uses its own RFC6979 implementation, not elliptic EC.sign.
    // Keep the known no-fix advisory visible and fail on any other/new advisory.
    assert.ok(
      finding.severity === 'low' &&
      (cwd === insight || finding.name === 'elliptic') &&
      finding.via.length > 0 &&
      finding.via.every(entry => reviewedLow[finding.name]?.includes(typeof entry === 'string' ? entry : entry.url)),
      `Unreviewed production finding in ${cwd}: ${finding.name} (${finding.severity})`
    );
  }
}

const target = process.argv[2];
if (target === 'runtime') {
  assert.ok(!fs.existsSync(path.join(packages, 'bitcore-node/node_modules')), 'full compile install leaked into the runtime');
  for (const cwd of [runtime, lib, p2p]) {
    const requireFromPackage = createRequire(path.join(cwd, 'package.json'));
    for (const forbidden of [
      'request', 'socks5-client', 'secp256k1', '@bitpay-labs/crypto-wallet-core',
      '@bitpay-labs/crypto-rpc', '@bitpay-labs/bitcore-wallet-client', '@solana/web3.js'
    ]) {
      assert.throws(() => requireFromPackage.resolve(forbidden), {code: 'MODULE_NOT_FOUND'},
        `Unexpected dependency available to ${cwd}: ${forbidden}`);
    }
    audit(cwd);
  }
} else if (target === 'insight') {
  audit(insight);
} else if (target === 'profile') {
  // Run this target with Docker networking disabled. Even a startup regression
  // cannot use any database or peer on the host.
  const temp = fs.mkdtempSync(path.join(tmpdir(), 'btg-profile-'));
  const config = path.join(temp, 'bitcore.json');
  const btg = {BTG: {regtest: {chainSource: 'p2p'}}};
  function start(contents) {
    fs.writeFileSync(config, contents, {mode: 0o600});
    const child = spawnSync(process.execPath, ['build/src/server-btg.js'], {
      cwd: runtime, encoding: 'utf8', timeout: 10_000,
      env: {...process.env, BITCORE_CONFIG_PATH: config, BITCORE_NODE_PROFILE: 'full'}
    });
    assert.equal(child.status, 1, child.error?.message || child.stderr);
    return child;
  }
  try {
    for (const [bitcoreNode, error] of [
      [{chains: {}}, /requires explicit BTG P2P networks/],
      [{chains: {BTC: {regtest: {chainSource: 'p2p'}}}}, /requires explicit BTG P2P networks/],
      [{chains: {BTG: {regtest: {chainSource: 'p2p', module: './bitcoin'}}}}, /does not allow custom modules/],
      [{chains: btg, host: '0.0.0.0'}, /requires an explicit loopback HTTP bind address/]
    ]) {
      assert.match(start(JSON.stringify({bitcoreNode})).stderr, error);
    }
    const secret = 'BTGSECRET';
    const invalid = start(`{"bitcoreNode":{"password":${secret}}}`);
    assert.match(invalid.stderr, /Invalid JSON in Bitcore config/);
    assert.ok(!(invalid.stderr + invalid.stdout).includes(secret), 'malformed configuration leaked a secret');
    console.log('BTG image rejected invalid profiles and did not log a malformed config excerpt.');
  } finally {
    fs.unlinkSync(config);
    fs.rmdirSync(temp);
  }
} else {
  throw new Error('Specify runtime, insight, or profile');
}
