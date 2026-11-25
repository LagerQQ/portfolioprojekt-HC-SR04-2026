import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const stubs = new Map([
  ['aws-amplify', 'export const Amplify = { configure() {} };'],
  ['aws-amplify/data', 'export const generateClient = () => globalThis.__telemetryTestClient;'],
  ['@aws-amplify/backend/function/runtime',
    'export const getAmplifyDataClientConfig = async () => ({ resourceConfig: {}, libraryOptions: {} });'],
  ['$amplify/env/graphqlIoTCoreTelemetry', 'export const env = {};'],
]);

let scenario;
globalThis.__telemetryTestClient = {
  models: {
    Devices: {
      get: async ({ device_id }) => {
        scenario.lookups.push(device_id);
        return { data: scenario.device, errors: scenario.getErrors };
      },
    },
    Telemetry: {
      create: async (input) => {
        scenario.creates.push(input);
        return { data: input, errors: null };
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
const { handler } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

const originalFetch = globalThis.fetch;
beforeEach(() => {
  scenario = {
    device: { owner: 'test-owner', webhook_telemetry_enabled: false, webhook_url: null },
    getErrors: null,
    lookups: [],
    creates: [],
    webhooks: [],
  };
  globalThis.fetch = async (url, options) => {
    scenario.webhooks.push({ url, body: JSON.parse(options.body) });
    return { status: 204 };
  };
});
after(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.__telemetryTestClient;
});

const event = (measurements) => ({
  device_id: 'TEST_DEVICE',
  timestamp: 1760000000000,
  ...measurements,
});

test('stores temperature and humidity and keeps the temperature webhook', async () => {
  scenario.device.webhook_telemetry_enabled = true;
  scenario.device.webhook_url = 'https://example.test/webhook';

  const response = await handler(event({ temperature: 21.5, humidity: 48 }));

  assert.equal(response.statusCode, 200);
  assert.deepEqual(scenario.lookups, ['TEST_DEVICE']);
  assert.deepEqual(scenario.creates, [{
    device_id: 'TEST_DEVICE', timestamp: '1760000000000',
    temperature: 21.5, humidity: 48, distanceCm: undefined, owner: 'test-owner',
  }]);
  assert.equal(scenario.webhooks[0].body.embeds[0].title, 'Temperature: 21.5°C');
});

test('stores humidity without a temperature and labels its webhook', async () => {
  scenario.device.webhook_telemetry_enabled = true;
  scenario.device.webhook_url = 'https://example.test/webhook';

  const response = await handler(event({ humidity: 0 }));

  assert.equal(response.statusCode, 200);
  assert.equal(scenario.creates[0].humidity, 0);
  assert.equal(scenario.webhooks[0].body.embeds[0].title, 'Humidity: 0%');
});

test('stores positive distanceCm and labels its webhook in cm', async () => {
  scenario.device.webhook_telemetry_enabled = true;
  scenario.device.webhook_url = 'https://example.test/webhook';

  const response = await handler(event({ distanceCm: 8.8 }));

  assert.equal(response.statusCode, 200);
  assert.equal(scenario.creates[0].distanceCm, 8.8);
  assert.equal(scenario.creates[0].owner, 'test-owner');
  assert.equal(scenario.webhooks[0].body.embeds[0].title, 'Distance: 8.8 cm');
});

test('rejects invalid distanceCm without creating empty telemetry', async () => {
  for (const distanceCm of [0, -1, NaN, Infinity, -Infinity, '8.8', null]) {
    scenario.lookups = [];
    scenario.creates = [];
    const response = await handler(event({ distanceCm }));
    assert.equal(response.statusCode, 400);
    assert.deepEqual(scenario.lookups, []);
    assert.deepEqual(scenario.creates, []);
  }
});

test('keeps a valid temperature when distanceCm is invalid', async () => {
  const response = await handler(event({ temperature: -3.2, distanceCm: 0 }));

  assert.equal(response.statusCode, 200);
  assert.equal(scenario.creates[0].temperature, -3.2);
  assert.equal(scenario.creates[0].distanceCm, undefined);
});

test('rejects messages without any valid measurements', async () => {
  const response = await handler(event({ temperature: '21', humidity: NaN }));

  assert.equal(response.statusCode, 400);
  assert.equal(scenario.creates.length, 0);
});

test('does not create telemetry when the device is missing or lacks an owner', async () => {
  for (const device of [null, { owner: null }]) {
    scenario.device = device;
    scenario.creates = [];
    const response = await handler(event({ distanceCm: 8.8 }));
    assert.equal(response.statusCode, 400);
    assert.equal(scenario.creates.length, 0);
  }
});
