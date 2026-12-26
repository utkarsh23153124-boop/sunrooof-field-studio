Three.js 0.186.1 (MIT, see LICENSE). The local ES module is bundled from the
published package without modifications. To reproduce with esbuild, copy
exports.txt to three-entry.js beside build/three.module.js and three.core.js
and run `esbuild three-entry.js --format=esm --minify --bundle --outfile=three.js`.
