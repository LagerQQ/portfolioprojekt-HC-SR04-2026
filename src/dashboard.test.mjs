import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const result = await build({
  entryPoints: [fileURLToPath(new URL('./dashboard.ts', import.meta.url))],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { connectionState, shadowIntervalMs, parseIntervalSeconds, formatTimestamp } =
  await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

test('connection status is never inferred from telemetry', () => {
  assert.equal(connectionState('connected'), 'ansluten');
  assert.equal(connectionState('disconnected'), 'frånkopplad');
  assert.equal(connectionState(null), 'okänd');
  assert.equal(connectionState('other'), 'okänd');
});

test('shadow intervals are read in milliseconds and invalid values are rejected', () => {
  assert.equal(shadowIntervalMs('{"sendInterval":60000}'), 60000);
  assert.equal(shadowIntervalMs({ sendInterval: 90000 }), 90000);
  assert.equal(shadowIntervalMs('{"sendInterval":"60000"}'), null);
  assert.equal(shadowIntervalMs('{broken'), null);
  assert.equal(shadowIntervalMs(null), null);
});

test('interval input accepts whole seconds from 1 through 3600', () => {
  assert.equal(parseIntervalSeconds('1'), 1);
  assert.equal(parseIntervalSeconds('5'), 5);
  assert.equal(parseIntervalSeconds('60'), 60);
  assert.equal(parseIntervalSeconds('120'), 120);
  assert.equal(parseIntervalSeconds('3600'), 3600);
  for (const input of ['', ' ', '0', '-1', '1.5', '3601', '1e3', '0x3c', 'abc', 'Infinity']) {
    assert.equal(parseIntervalSeconds(input), null);
  }
});

test('timestamps are formatted locally without fabricating a date', () => {
  assert.equal(formatTimestamp(undefined), 'Ingen telemetri ännu');
  assert.equal(formatTimestamp('invalid'), 'Okänd tid');
  assert.match(formatTimestamp('1735689600000'), /2025/);
});
