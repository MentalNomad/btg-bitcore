'use strict';

const fs = require('fs');
const path = require('path');

const buildDirectory = path.resolve(__dirname, '..', 'build');
const insightDirectory = path.join(buildDirectory, 'insight');
const assets = ['asset-manifest.json', 'favicon.ico', 'robots.txt', 'static'];

if (!fs.existsSync(buildDirectory)) {
  throw new Error(`Insight build directory does not exist: ${buildDirectory}`);
}

fs.mkdirSync(insightDirectory, {recursive: true});
for (const asset of assets) {
  const source = path.join(buildDirectory, asset);
  const destination = path.join(insightDirectory, asset);
  if (!fs.existsSync(source)) {
    throw new Error(`Expected Insight build asset is missing: ${source}`);
  }
  fs.renameSync(source, destination);
}
