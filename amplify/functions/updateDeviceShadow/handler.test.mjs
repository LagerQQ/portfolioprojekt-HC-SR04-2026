import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { after, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const stubs = new Map([
  ['aws-amplify', 'export const Amplify = { configure() {} };'],
  ['aws-amplify/data', 'export const generateClient = () => globalThis.__shadowTestClient;'],
  ['@aws-amplify/backend/function/runtime',
    'export const getAmplifyDataClientConfig = async () => ({ resourceConfig: {}, libraryOptions: {} });'],
  ['$amplify/env/updateDeviceShadow', 'export const env = {};'],
  ['@aws-sdk/client-iot',
    'export class DescribeEndpointCommand { constructor(input) { this.input = input; } }\n' +
    'export class IoTClient { async send(command) { globalThis.__shadowScenario.endpointCommands.push(command.input); return { endpointAddress: "iot.example.test" }; } }'],
  ['@aws-sdk/client-iot-data-plane',
    'export class UpdateThingShadowCommand { constructor(input) { this.input = input; } }\n' +
    'export class IoTDataPlaneClient { constructor(options) { globalThis.__shadowScenario.endpoints.push(options.endpoint); } async send(command) { globalThis.__shadowScenario.shadows.push(command.input); return {}; } }'],
]);

let scenario;
globalThis.__shadowTestClient = {
  models: {
    Devices: {
      get: async ({ device_id }) => {
        scenario.lookups.push(device_id);
        return { data: scenario.device, errors: scenario.getErrors };
      },
      update: async (input) => {
        scenario.updates.push(input);
        return { errors: scenario.updateErrors };
      },
    },
  },
};

const result = await build({
  entryPoints: [fileURLToPath(new URL('./handler.ts', import.meta.url))],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  plugins: [{
    name: 'mock-aws-dependencies',
    setup(buildApi) {
      buildApi.onResolve({ filter: /.*/ }, ({ path }) =>
        stubs.has(path) ? { path, namespace: 'stub' } : undefined);
      buildApi.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({
        contents: stubs.get(path),
        loader: 'js',
      }));
    },
  }],
});
const { handler } = await import('data:text/javascript;base64,' +
  Buffer.from(result.outputFiles[0].text).toString('base64'));

beforeEach(() => {
  scenario = {
    device: {
      owner: 'owner-1',
      device_type: 'esp32',
      shadow_desired: '{"otherSetting":true,"sendInterval":60000}',
    },
    getErrors: null,
    updateErrors: null,
    lookups: [],
    updates: [],
    endpointCommands: [],
    endpoints: [],
    shadows: [],
  };
  globalThis.__shadowScenario = scenario;
});
after(() => {
  delete globalThis.__shadowTestClient;
  delete globalThis.__shadowScenario;
});

const event = (sendInterval, sub = 'owner-1') => ({
  arguments: { device_id: 'TEST_DEVICE', sendInterval },
  identity: sub ? { sub } : null,
});

for (const seconds of [1, 5, 60, 3600]) {
  test('accepts ' + seconds + ' seconds and writes milliseconds to Shadow', async () => {
    const response = await handler(event(seconds));
    assert.equal(response, 'ok');
    assert.deepEqual(scenario.lookups, ['TEST_DEVICE']);
    assert.deepEqual(scenario.endpointCommands, [{ endpointType: 'iot:Data-ATS' }]);
    assert.deepEqual(scenario.endpoints, ['https://iot.example.test']);
    assert.equal(scenario.shadows.length, 1);
    assert.equal(scenario.shadows[0].thingName, 'TEST_DEVICE');
    assert.deepEqual(JSON.parse(Buffer.from(scenario.shadows[0].payload).toString()), {
      state: { desired: { sendInterval: seconds * 1000 } },
    });
    assert.equal(scenario.updates.length, 1);
    assert.deepEqual(JSON.parse(scenario.updates[0].shadow_desired), {
      otherSetting: true,
      sendInterval: seconds * 1000,
    });
  });
}

test('rejects zero, negative, decimal, over-limit and nonnumeric intervals before AWS calls', async () => {
  for (const seconds of [0, -1, 1.5, 3601, NaN, Infinity, '5']) {
    await assert.rejects(handler(event(seconds)), /1 to 3600 seconds/);
  }
  assert.deepEqual(scenario.lookups, []);
  assert.deepEqual(scenario.shadows, []);
  assert.deepEqual(scenario.updates, []);
});

test('rejects a caller who does not own the device', async () => {
  await assert.rejects(handler(event(5, 'another-owner')), /Not the owner/);
  await assert.rejects(handler(event(5, null)), /Not the owner/);
  assert.deepEqual(scenario.lookups, ['TEST_DEVICE', 'TEST_DEVICE']);
  assert.deepEqual(scenario.shadows, []);
  assert.deepEqual(scenario.updates, []);
});

test('rejects a missing device and a non-ESP32 device', async () => {
  scenario.device = null;
  await assert.rejects(handler(event(5)), /Not the owner/);
  scenario.device = { owner: 'owner-1', device_type: 'weatherStation' };
  await assert.rejects(handler(event(5)), /only be set for an ESP32/);
  assert.deepEqual(scenario.shadows, []);
});
