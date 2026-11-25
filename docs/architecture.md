# Architecture

SENTINEL separates physical measurement, secure transport, ingestion, storage, and display.

```mermaid
flowchart LR
  S[HC-SR04] -->|TRIG D2 / ECHO D3 via level converter| N[Arduino Nano ESP32]
  N -->|MQTT/TLS: device-id/telemetry| I[AWS IoT Core]
  I -->|IoT Rule adds device_id and timestamp| L[Telemetry Lambda]
  L -->|Look up Devices owner, then create Telemetry| D[Amplify Data / DynamoDB]
  D --> U[React UI]
  U -->|Desired sendInterval| H[Device Shadow Lambda]
  H --> SH[AWS IoT Device Shadow]
  SH --> N
```

## Measurement and ingestion

The Nano sends a 10 µs trigger pulse and measures the echo with a 30 ms timeout. An absent echo is invalid and is not published. A valid duration is converted to centimeters using the sound's round trip and a nominal speed of 0.0343 cm/µs. The firmware publishes JSON with a numeric `distanceCm` field; it also retains scheduled and button-triggered telemetry.

The existing IoT Rule is configured outside this repository:

```sql
SELECT *, topic(1) as device_id, timestamp() as timestamp FROM '+/telemetry'
```

`graphqlIoTCoreTelemetry` accepts only finite `distanceCm` numbers above zero. It keeps finite temperature and humidity values for older telemetry. It skips database creation if no valid measurement remains. A `Devices` row with the matching `device_id` and nonempty `owner` is required; the Lambda writes that owner into the Telemetry row. The model uses `device_id` and `timestamp` as its identifier. Telemetry webhooks describe distance in centimeters when present.

## Device Shadow and other functions

The existing backend also contains IoT connection-status handling, Shadow storage, Shadow update, and the SMHI weather polling job. The UI sends a desired interval in seconds; the Shadow update handler converts it to milliseconds for the device. These functions and the older temperature/humidity fields are retained in the portfolio copy.

## Environment boundary

This source copy does not include AWS credentials, certificate material, `amplify_outputs.json`, generated `.amplify/` types, or a deployed AWS stack. Deploying the backend, configuring the IoT Rule, registering the device, and providing an owner record are separate operational steps. `amplify.yml` includes a backend deployment command for Amplify Hosting, so review the target account and branch before any push that could trigger that pipeline.
