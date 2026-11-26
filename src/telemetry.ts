export type TelemetryReading = {
  device_id: string;
  timestamp: string;
  distanceCm?: number | null;
  temperature?: number | null;
  humidity?: number | null;
};

export function isFiniteMeasurement(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isValidDistance(value: unknown): value is number {
  return isFiniteMeasurement(value) && value > 0;
}

export function readingsForDevice(
  readings: readonly TelemetryReading[],
  deviceId: string,
): TelemetryReading[] {
  if (!deviceId) return [];

  return readings
    .filter((reading) =>
      reading.device_id === deviceId &&
      Number.isFinite(Number(reading.timestamp)) &&
      Number(reading.timestamp) > 0,
    )
    .sort((a, b) => Number(a.timestamp) - Number(b.timestamp));
}

export function latestValidDistance(readings: readonly TelemetryReading[]): number | null {
  for (let index = readings.length - 1; index >= 0; index--) {
    const distance = readings[index].distanceCm;
    if (isValidDistance(distance)) return distance;
  }
  return null;
}
