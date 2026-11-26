import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const result = await build({
  entryPoints: [fileURLToPath(new URL('./telemetry.ts', import.meta.url))],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { isFiniteMeasurement, isValidDistance, readingsForDevice, latestValidDistance } =
  await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

test('filters one device and sorts valid timestamps chronologically', () => {
  const rows = [
    { device_id: 'ESP32', timestamp: '3000', distanceCm: 30 },
    { device_id: 'OTHER', timestamp: '1500', distanceCm: 15 },
    { device_id: 'ESP32', timestamp: 'invalid', distanceCm: 99 },
    { device_id: 'ESP32', timestamp: '1000', distanceCm: 10 },
  ];

  assert.deepEqual(readingsForDevice(rows, 'ESP32').map((row) => row.timestamp), ['1000', '3000']);
  assert.equal(latestValidDistance(readingsForDevice(rows, 'ESP32')), 30);
  assert.deepEqual(readingsForDevice(rows, ''), []);
  assert.equal(rows[0].timestamp, '3000');
});

test('latest distance skips missing and invalid values without inventing zero', () => {
  const rows = [
    { device_id: 'ESP32', timestamp: '1000', distanceCm: 8.8 },
    { device_id: 'ESP32', timestamp: '2000', distanceCm: 0 },
    { device_id: 'ESP32', timestamp: '3000', distanceCm: Number.NaN },
    { device_id: 'ESP32', timestamp: '4000', distanceCm: null },
  ];

  assert.equal(latestValidDistance(readingsForDevice(rows, 'ESP32')), 8.8);
  assert.equal(latestValidDistance(readingsForDevice(rows, 'OTHER')), null);
  for (const value of [undefined, null, 0, -1, Infinity, NaN, '8.8']) {
    assert.equal(isValidDistance(value), false);
  }
});

test('legacy temperature and humidity keep finite zero values', () => {
  assert.equal(isFiniteMeasurement(0), true);
  assert.equal(isFiniteMeasurement(-3.2), true);
  assert.equal(isFiniteMeasurement(null), false);
  assert.equal(isFiniteMeasurement(Infinity), false);
});
