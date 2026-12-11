// F01: the add-on is reached only through Home Assistant's ingress, never a published port.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const config = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../config.yaml'), 'utf8');

test('add-on config: ingress only, no direct port', () => {
  assert.match(config, /^ingress: true$/m);
  assert.doesNotMatch(config, /^ports:/m, 'no port is published');
  assert.doesNotMatch(config, /^ports_description:/m);
  assert.doesNotMatch(config, /^\s+\d+\/(tcp|udp):/m, 'no port mapping anywhere');
});
