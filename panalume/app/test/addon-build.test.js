// Packaging: Home Assistant must build this add-on from this repository's Dockerfile.
// With an image: line it pulls that registry's image tagged with version instead (the
// upstream release), and none of this repository's code would run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const addon = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const config = fs.readFileSync(path.join(addon, 'config.yaml'), 'utf8');
const dockerfile = fs.readFileSync(path.join(addon, 'Dockerfile'), 'utf8');

test('add-on config: built locally, not pulled', () => {
  assert.doesNotMatch(config, /^image:/m, 'no image: line, so Home Assistant builds the Dockerfile');
  assert.match(config, /^version: "\d+\.\d+\.\d+"$/m);
});

test('Dockerfile builds the app from this repository\'s source', () => {
  assert.match(dockerfile, /^COPY app\/ \.\/$/m, 'copies panalume/app into the build stage');
  assert.match(dockerfile, /^RUN npm run build/m, 'runs the app build');
  assert.match(dockerfile, /^COPY --from=build \/app\/dist \.\/dist$/m, 'ships the built app');
  assert.match(dockerfile, /^COPY --from=build \/app\/server \.\/server$/m, 'ships the server from the source');
});
