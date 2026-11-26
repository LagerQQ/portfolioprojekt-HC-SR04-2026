# Architecture

SENTINEL separates physical measurement, secure transport, ingestion, storage, and display.

![SENTINEL system architecture](diagrams/sentinel-architecture.svg)

[Editable Mermaid source](diagrams/sentinel-architecture.mmd). Repeated nodes represent the same services in separate flows. The diagram follows the firmware, `amplify/backend.ts`, Data schema, Lambda handlers, and React client. Asterisks identify IoT Rules configured outside this repository; dashed links mark the Shadow/status integration contracts whose deployed routing has not been inspected.

## Hardware and transport

HC-SR04 TRIG and ECHO pass through a 5 V / 3.3 V logic level converter to Nano D2 and D3. The sensor uses USB 5 V/VBUS and all components share ground. The Nano connects over WiFi to AWS IoT Core using MQTT on port 8883 with a root CA, device certificate and private key. Its Thing name and MQTT client ID are derived from its MAC address. The same connection carries telemetry and Shadow messages.

## Measurement and ingestion

The Nano sends a 10 µs trigger pulse and measures the echo with a 30 ms timeout. An absent echo is invalid and is not published. A valid duration is converted to centimeters using the sound's round trip and a nominal speed of 0.0343 cm/µs. The firmware publishes JSON with a numeric `distanceCm` field; it also retains scheduled and button-triggered telemetry.

The existing IoT Rule is configured outside this repository:

```sql
SELECT *, topic(1) as device_id, timestamp() as timestamp FROM '+/telemetry'
```

`graphqlIoTCoreTelemetry` accepts only finite `distanceCm` numbers above zero. It keeps finite temperature and humidity values for older telemetry. It skips database creation if no valid measurement remains. A `Devices` row with the matching `device_id` and nonempty `owner` is required; the Lambda writes that owner into the Telemetry row. The model uses `device_id` and `timestamp` as its identifier. Telemetry webhooks describe distance in centimeters when present.

## Device Shadow: command and acknowledgement

1. The authenticated React client calls the Amplify Data `UpdateDeviceShadow` mutation with an integer interval of 1–3600 seconds.
2. `updateDeviceShadow` checks the device owner against the caller's Cognito subject and requires `device_type: esp32`. It converts seconds to milliseconds, calls `UpdateThingShadow` with `state.desired.sendInterval`, then caches the desired interval in `Devices.shadow_desired`.
3. The Nano subscribes to `$aws/things/<thing-name>/shadow/update/delta` and `shadow/get/accepted`, applies `sendInterval`, and publishes `state.reported` to `shadow/update`. It requests the Shadow at startup and also subscribes to `shadow/get/rejected`.
4. `storeDeviceShadow` expects an external event containing `device_id`, `shadow_desired` and `shadow_reported`, and stores those fields in `Devices`. The Shadow topic selection, SQL transformation and Lambda invocation permission are not defined in this repository; the diagram marks that external integration explicitly.
5. The dashboard observes `Devices`, converts milliseconds back to seconds, and distinguishes desired from reported values. A successful mutation alone is not device acknowledgement.

## Online/offline status

`graphqlIoTCoreStatus` expects IoT connection lifecycle events containing `clientId`, `eventType` and `timestamp`. It looks up the device and owner, then writes `eventType` to `Devices.status`. External IoT routing must deliver these events; its exact rule SQL and configuration are not included here.

The React client maps `connected` to online, `disconnected` to offline, and other/missing values to unknown. It does not infer online status from recent telemetry. This is the last stored connection event, not an independent reachability probe.

## Data, authentication and dashboard

Amplify Gen 2 defines Cognito email sign-in, Amplify Data (AppSync GraphQL), and the DynamoDB-backed `Devices` and `Telemetry` models. Model access is owner-scoped; backend functions use the Amplify Data client with IAM authorization. The dashboard uses `observeQuery` for initial data and subsequent model updates, rather than connecting directly to MQTT or DynamoDB.

`Devices` holds identity/ownership, device type, connection status, webhook settings and cached Shadow state. `Telemetry` stores `distanceCm` and optional legacy temperature/humidity fields. The UI provides latest distance, history, recent readings, device records, interval control and webhook settings. Creating a device record does not provision IoT certificates, policies or Things.

## Discord notifications

After a successful telemetry creation or status update, the corresponding Lambda checks `Devices.webhook_url` and its separate `webhook_telemetry_enabled` or `webhook_status_enabled` flag. It sends an HTTPS POST with a Discord embed. Distance messages use centimeters; status messages use the connection event. The dashboard saves these settings through Amplify Data. Webhook delivery is separate from persistence: data can be stored even if notification delivery fails.

## Retained weather job

`pollSmhi` is registered in the backend with a schedule every 20 minutes. It fetches SMHI temperature readings for `weatherStation` device records and writes owner-associated Telemetry through Amplify Data. This auxiliary path is omitted from the distance-monitoring diagram; it does not use the HC-SR04 or the telemetry Lambda's Discord path.

## Environment and evidence boundary

The supplied screenshots show distance history, a reported interval and connected status in the dashboard, plus Discord distance notifications. They document an existing environment, but cannot identify its deployed commit, branch, rule configuration or current AWS state. This review did not access AWS or perform deployment or live hardware tests.

This repository does not include AWS credentials, certificate material, `amplify_outputs.json` or generated `.amplify/` types. The backend defines Auth, Data, the four IoT-related functions and the SMHI job; it grants `updateDeviceShadow` endpoint discovery and Shadow update permissions. It does **not** define the external IoT Rules or device provisioning. Deploying the backend, configuring those integrations, registering the device and providing an owner record remain environment-specific steps. `amplify.yml` includes `ampx pipeline-deploy` for Amplify Hosting, so review the target account and branch before any push that could trigger that pipeline.

## Editing the diagram

Edit `diagrams/sentinel-architecture.mmd` and regenerate the adjacent SVG with Mermaid CLI. The SVG uses a dark background, embedded styling and SVG text labels (no external fonts or HTML labels), so it can be embedded as a relative README image on GitHub. Keep the external-integration markers and the separate command/acknowledgement paths when editing.

From the repository root, using Mermaid CLI 12.2.0:

```sh
npx --package=@mermaid-js/mermaid-cli@12.2.0 mmdc -i docs/diagrams/sentinel-architecture.mmd -o docs/diagrams/sentinel-architecture.svg -b '#071724' --size 2000 --no-font-embed
```

If using an existing browser instead of Puppeteer's bundled browser, add `-p <local-puppeteer-config.json>` with its `executablePath`. Keep machine-specific paths outside the repository. Preview the SVG as an image and check the relative README image links after regeneration.
