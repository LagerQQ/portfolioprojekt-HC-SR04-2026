# SENTINEL – IoT Distance Monitoring System

SENTINEL measures distance with an HC-SR04 and an Arduino Nano ESP32, sends measured centimeters through AWS IoT Core, and stores telemetry through an Amplify Gen 2 backend. This repository is a separate portfolio copy of the working school project. **This new repository has not been deployed.**

## System

| Layer | Components |
| --- | --- |
| Device | Arduino Nano ESP32 (ESP32-S3), HC-SR04, four-channel 3.3 V/5 V logic level converter |
| Transport | Wi-Fi, MQTT over TLS with device certificates, AWS IoT Core, Device Shadow |
| Backend | IoT Rule, Lambda handlers, Amplify Gen 2 Data models backed by DynamoDB |
| UI | React, Vite, Amplify client |

The firmware publishes numeric `distanceCm` to `<device-id>/telemetry`. The existing IoT Rule adds `device_id` and a timestamp before invoking `graphqlIoTCoreTelemetry`; that handler requires a matching `Devices` record with an `owner`. Temperature and humidity remain optional for older data and the SMHI job. See [architecture](docs/architecture.md) for the full data and Shadow flows.

## Hardware wiring

The HC-SR04 is powered from USB 5 V/VBUS. The sensor, converter, and Nano share ground. The converter's HV reference is 5 V and its LV reference is 3.3 V.

| Signal | Connection |
| --- | --- |
| HC-SR04 TRIG | HV1 → LV1 → Nano **D2** (ESP32-S3 GPIO5) |
| HC-SR04 ECHO | HV2 → LV2 → Nano **D3** (ESP32-S3 GPIO6) |
| HC-SR04 VCC | USB 5 V/VBUS |
| All GND | Common ground |

The firmware retains a button interrupt on `SEND_PIN 0`. On Nano ESP32, numeric pin `0` means D0 in the default **By Arduino pin** mode and GPIO0 in legacy GPIO numbering. Check the button wiring and IDE pin-numbering mode before flashing. The distance pins use `D2` and `D3` names in either mode.

## Repository layout

- `amplify/`, `src/`, `public/`, and root build files: copied Amplify Gen 2 and React application.
- `firmware/aws-iot-esp32/v1_aws_iotcore_esp32/`: AWS IoT firmware and a placeholder configuration example.
- `firmware/hc-sr04-test/hc_sr04_test/`: standalone distance and Serial Monitor test.
- `docs/`: architecture and upstream template license.

## Local setup

Use Node.js 20.20+ and npm 10.8+ (see `package.json`). From the repository root:

```sh
npm ci
node --test amplify/functions/graphqlIoTCoreTelemetry/handler.test.mjs
```

The React app imports `amplify_outputs.json` from the root. Obtain that file from **your own** Amplify environment before running `npm run dev` or `npm run build`; it is deliberately not included or tracked. Amplify's generated `.amplify/` function types are likewise omitted and are produced during backend synthesis. The existing `amplify.yml` contains `ampx pipeline-deploy`, so connecting and pushing this repository to Amplify Hosting can change AWS resources. No such action is part of this copy.

For the firmware, install **Arduino ESP32 Boards**, **ArduinoJson**, and **MQTT by Joel Gaehwiler**. Copy `firmware/aws-iot-esp32/v1_aws_iotcore_esp32/secrets.example.h` to `secrets.h` in the same directory, replace every placeholder locally, and keep that file private. Open the `.ino` in Arduino IDE, select **Arduino Nano ESP32**, and use Serial Monitor at 115200 baud. The standalone HC-SR04 test requires no AWS configuration. Do not flash either sketch until its wiring and target board are checked.

## Verification status

- **Physically verified in the existing project:** the standalone HC-SR04 test measured real distances of approximately 3.6–120.9 cm.
- **Observed in the existing AWS setup:** the Nano published a real `distanceCm` measurement to its `<device-id>/telemetry` topic.
- **Backend source:** the distance-aware handler and its seven local tests are included. The existing `Devices` model has a record for the test device with an `owner`, as previously confirmed.
- **Not yet verified for this new repository:** a fresh Amplify backend deployment, IoT Rule and device provisioning in a new environment, a new `amplify_outputs.json`, and end-to-end data display in the React UI. The current UI has not been extended to display `distanceCm`.

## Security and attribution

Real Wi-Fi credentials, TLS keys, certificates, webhooks, generated Amplify outputs, and dependency/build directories are excluded. Review `git status` and run a secret scan before the first commit or any future publication.

The Amplify/React starter code derives from the **AWS Amplify React+Vite Starter Template**, copyright Amazon.com, Inc., under the **MIT No Attribution (MIT-0)** license. Its license text is preserved in [docs/third-party/Amplify-template-LICENSE.txt](docs/third-party/Amplify-template-LICENSE.txt). That upstream license does not establish a license for this project's original firmware or later application work. Confirm authorship and choose a project license before making the repository public.
