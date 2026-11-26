import { useEffect, useState } from "react";
import type { Schema } from "../amplify/data/resource";
import { generateClient } from "aws-amplify/data";

import moment from "moment";
import { Line } from 'react-chartjs-2';
import { isFiniteMeasurement, isValidDistance, latestValidDistance, readingsForDevice } from './telemetry';

import {
  Badge,
  Button,
  Card,
  Collection,
  Divider,
  Flex,
  useAuthenticator,
  View,
  SelectField,
  TextField,
  SwitchField,
} from '@aws-amplify/ui-react';

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import type { ChartOptions } from 'chart.js';


ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

const client = generateClient<Schema>();

const distanceChartOptions: ChartOptions<'line'> = {
  responsive: true,
  interaction: { mode: 'index', intersect: false },
  scales: {
    x: { title: { display: true, text: 'Date and time' } },
    y: {
      title: { display: true, text: 'Distance (cm)' },
      ticks: { callback: (value) => `${value} cm` },
    },
  },
};

const legacyChartOptions: ChartOptions<'line'> = {
  responsive: true,
  interaction: { mode: 'index', intersect: false },
  scales: {
    x: { title: { display: true, text: 'Date and time' } },
    y: {
      type: 'linear',
      position: 'left',
      ticks: { callback: (value) => `${value} °C` },
    },
    y1: {
      type: 'linear',
      position: 'right',
      ticks: { callback: (value) => `${value} %` },
    },
  },
};

function readShadow(value: unknown): { sendInterval?: number } {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed && typeof parsed === "object" ? parsed as { sendInterval?: number } : {};
  } catch {
    return {};
  }
}

function App() {

  const { user, signOut } = useAuthenticator();

  const [selectedOption, setSelectedOption] = useState<string>("");

  const [newDeviceId, setNewDeviceId] = useState("");
  const [newDeviceType, setNewDeviceType] = useState("esp32");

  const [devices, setDevices] = useState<Array<Schema["Devices"]["type"]>>([]);
  const [telemetries, setTelemetry] = useState<Array<Schema["Telemetry"]["type"]>>([]);
  const [currentTime, setCurrentTime] = useState<number | undefined>();
  const selectedDeviceId = devices.some((device) => device.device_id === selectedOption)
    ? selectedOption
    : devices.find((device) => device.device_type === 'esp32')?.device_id ?? devices[0]?.device_id ?? '';

  useEffect(() => {
    const subscription = client.models.Telemetry.observeQuery().subscribe({
      next: (data) => { setTelemetry([...data.items]) },
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const subscription = client.models.Devices.observeQuery().subscribe({
      next: (data) => { setDevices([...data.items]) },
    });
    return () => subscription.unsubscribe();
  }, []);

  // Update current time every 30 seconds to refresh "Last Seen" timestamps
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000); // Update every 30 seconds

    return () => clearInterval(interval);
  }, []);

  function createDevice() {
    if (!newDeviceId) return;
    client.models.Devices.create({
      device_id: newDeviceId,
      owner: user.userId,
      device_type: newDeviceType,
    });
    setNewDeviceId("");
  }

  function deleteDevice(device_id: string) {
    client.models.Devices.delete({ device_id })
  }

  const selectedTelemetries = readingsForDevice(telemetries, selectedDeviceId);
  const labels = selectedTelemetries.map((reading) =>
    moment(Number(reading.timestamp)).format('YYYY-MM-DD HH:mm:ss'),
  );
  const latestDistance = latestValidDistance(selectedTelemetries);
  const hasLegacyMeasurements = selectedTelemetries.some((reading) =>
    isFiniteMeasurement(reading.temperature) || isFiniteMeasurement(reading.humidity),
  );

  const distanceChartData = {
    labels,
    datasets: [{
      label: 'Distance (cm)',
      data: selectedTelemetries.map((reading) =>
        isValidDistance(reading.distanceCm) ? reading.distanceCm : null,
      ),
      borderColor: 'rgb(54, 162, 235)',
      backgroundColor: 'rgba(54, 162, 235, 0.5)',
      spanGaps: false,
    }],
  };

  const legacyChartData = {
    labels,
    datasets: [
      {
        label: 'Temperature',
        data: selectedTelemetries.map((reading) =>
          isFiniteMeasurement(reading.temperature) ? reading.temperature : null,
        ),
        borderColor: 'rgb(255, 99, 132)',
        backgroundColor: 'rgba(255, 99, 132, 0.5)',
        yAxisID: 'y',
        spanGaps: false,
      },
      {
        label: 'Humidity',
        data: selectedTelemetries.map((reading) =>
          isFiniteMeasurement(reading.humidity) ? reading.humidity : null,
        ),
        borderColor: 'rgb(99, 255, 132)',
        backgroundColor: 'rgba(99, 255, 132, 0.5)',
        yAxisID: 'y1',
        spanGaps: false,
      },
    ],
  };


  return (
    <main>
      <h1>{user?.signInDetails?.loginId}'s Devices</h1>
      <Divider padding="xs" />
      <h3>Devices</h3>
      {
        <>
          <TextField
            label="Device ID"
            descriptiveText="For a weather station, use the SMHI station number"
            value={newDeviceId}
            onChange={(e) => setNewDeviceId(e.target.value)}
          />
          <SelectField
            label="Type"
            value={newDeviceType}
            onChange={(e) => setNewDeviceType(e.target.value)}
          >
            <option value="esp32">ESP32</option>
            <option value="weatherStation">Weather Station</option>
          </SelectField>
          <Button variation="primary" onClick={createDevice}>
            Add Device
          </Button>
        </>
      }

      <Divider padding="xs" />

      <Collection
        items={devices}
        type="list"
        direction="row"
        gap="20px"
        wrap="nowrap"
      >
        {(item, index) => {
          const desired = readShadow(item.shadow_desired).sendInterval;
          const reported = readShadow(item.shadow_reported).sendInterval;
          const deviceReadings = readingsForDevice(telemetries, item.device_id);
          const lastSeenTimestamp = deviceReadings[deviceReadings.length - 1]?.timestamp;
          return (
            <Card
              key={index}
              borderRadius="medium"
              maxWidth="20rem"
              variation="outlined"
            >

              <View padding="xs">

                <br />
                <Flex>
                  Status:
                  <Badge variation={(item?.status == "connected") ? "success" : "error"} key={item.device_id}>
                    {item?.status ? item?.status.charAt(0).toUpperCase() + String(item?.status).slice(1) : ""}
                  </Badge>
                </Flex>
                <Flex>
                  Last Seen: {lastSeenTimestamp ? moment(Number(lastSeenTimestamp)).from(currentTime) : "Never"}
                </Flex>
                <br />
                <Flex>ID: {item.device_id}</Flex>
                <TextField
                  label="Webhook URL"
                  defaultValue={item.webhook_url ?? ""}
                  onBlur={(e) =>
                    client.models.Devices.update({
                      device_id: item.device_id,
                      webhook_url: e.target.value,
                    })
                  }
                />
                <SwitchField
                  label="Webhook telemetry enabled"
                  isChecked={item.webhook_telemetry_enabled === true}
                  onChange={(e) =>
                    client.models.Devices.update({
                      device_id: item.device_id,
                      webhook_telemetry_enabled: e.target.checked,
                    })
                  }
                />
                <SwitchField
                  label="Webhook status enabled"
                  isChecked={item.webhook_status_enabled === true}
                  onChange={(e) =>
                    client.models.Devices.update({
                      device_id: item.device_id,
                      webhook_status_enabled: e.target.checked,
                    })
                  }
                />
                {item.device_type === "esp32" && (
                  <>
                    <TextField
                      label="Send interval"
                      type="number"
                      min={60}
                      descriptiveText="Minimum 60 seconds"
                      key={`${item.device_id}-${desired ?? ""}-${reported ?? ""}`}
                      defaultValue={desired != null ? String(desired / 1000) : reported != null ? String(reported / 1000) : ""}
                      onBlur={(e) => {
                        const sendInterval = Number(e.target.value);
                        if (!Number.isInteger(sendInterval) || sendInterval < 60) return;
                        client.mutations.UpdateDeviceShadow({
                          device_id: item.device_id,
                          sendInterval,
                        });
                      }}
                    />
                    <div>Current: {reported != null ? reported / 1000 : "unknown"} seconds</div>
                    {desired !== reported && desired != null && (
                      <div>Pending: {desired / 1000} seconds</div>
                    )}
                  </>
                )}
                <br />
                <Button variation="destructive" isFullWidth onClick={() => deleteDevice(item.device_id)}>
                  Delete
                </Button>
              </View>
            </Card>
          );
        }}
      </Collection>

      <Divider padding="xs" />
      <SelectField
        label="Telemetry"
        descriptiveText="Select a device"
        value={selectedDeviceId}
        onChange={(e) => { setSelectedOption(e.target.value) }}
      >
        <option value="" disabled>Select a device</option>
        {devices.map((device) => (
          <option key={device.device_id} value={device.device_id}>{device.device_id}</option>
        ))}
      </SelectField>

      <View padding="xs">
        {selectedDeviceId ? (
          <>
            <h3>Distance</h3>
            {latestDistance !== null ? (
              <>
                <div>Latest distance: {latestDistance} cm</div>
                <Line options={distanceChartOptions} data={distanceChartData} />
              </>
            ) : (
              <div>No valid distance measurements for this device.</div>
            )}
            {hasLegacyMeasurements && (
              <>
                <h3>Temperature and humidity</h3>
                <Line options={legacyChartOptions} data={legacyChartData} />
              </>
            )}
          </>
        ) : (
          <div>Select a device to view telemetry.</div>
        )}
      </View>

      <Divider padding="xs" />

      <button onClick={signOut}>Sign out</button>
    </main>
  );
}

export default App;
