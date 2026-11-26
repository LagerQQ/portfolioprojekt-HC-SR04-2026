import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Schema } from "../amplify/data/resource";
import { generateClient } from "aws-amplify/data";
import { useAuthenticator } from "@aws-amplify/ui-react";
import { Line } from "react-chartjs-2";
import { distanceChartOptions, distanceFormatter, legacyChartOptions } from "./charts";
import SettingsPanel from "./SettingsPanel";
import {
  checkErrors,
  connectionState,
  formatTimestamp,
  getErrorMessage,
  shadowIntervalMs,
} from "./dashboard";
import type { Notice } from "./dashboard";
import {
  isFiniteMeasurement,
  isValidDistance,
  latestValidDistance,
  readingsForDevice,
} from "./telemetry";

type Device = Schema["Devices"]["type"];
type Page = "overview" | "devices" | "settings";

const client = generateClient<Schema>();

function App() {
  const { user, signOut } = useAuthenticator();
  const [page, setPage] = useState<Page>("overview");
  const [selectedOption, setSelectedOption] = useState("");
  const [newDeviceId, setNewDeviceId] = useState("");
  const [newDeviceType, setNewDeviceType] = useState("esp32");
  const [devices, setDevices] = useState<Device[]>([]);
  const [telemetries, setTelemetry] = useState<Array<Schema["Telemetry"]["type"]>>([]);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [telemetryLoading, setTelemetryLoading] = useState(true);
  const [devicesError, setDevicesError] = useState("");
  const [telemetryError, setTelemetryError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState("");

  useEffect(() => {
    const subscription = client.models.Telemetry.observeQuery().subscribe({
      next: (data) => { setTelemetry([...data.items]); setTelemetryLoading(false); setTelemetryError(""); },
      error: (error) => { setTelemetryError(getErrorMessage(error)); setTelemetryLoading(false); },
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const subscription = client.models.Devices.observeQuery().subscribe({
      next: (data) => { setDevices([...data.items]); setDevicesLoading(false); setDevicesError(""); },
      error: (error) => { setDevicesError(getErrorMessage(error)); setDevicesLoading(false); },
    });
    return () => subscription.unsubscribe();
  }, []);

  const selectedDeviceId = devices.some((device) => device.device_id === selectedOption)
    ? selectedOption
    : devices.find((device) => device.device_type === "esp32")?.device_id ?? devices[0]?.device_id ?? "";
  const selectedDevice = devices.find((device) => device.device_id === selectedDeviceId);
  const selectedTelemetries = readingsForDevice(telemetries, selectedDeviceId);
  const validDistanceReadings = selectedTelemetries.filter((reading) => isValidDistance(reading.distanceCm));
  const latestDistance = latestValidDistance(selectedTelemetries);
  const lastReading = selectedTelemetries[selectedTelemetries.length - 1];
  const lastSeen = lastReading ? formatTimestamp(lastReading.timestamp) : "Ingen telemetri ännu";
  const reportedMs = shadowIntervalMs(selectedDevice?.shadow_reported);
  const desiredMs = shadowIntervalMs(selectedDevice?.shadow_desired);
  const status = connectionState(selectedDevice?.status);
  const hasLegacyMeasurements = selectedTelemetries.some((reading) =>
    isFiniteMeasurement(reading.temperature) || isFiniteMeasurement(reading.humidity),
  );
  const distanceChartData = {
    labels: validDistanceReadings.map((reading) => formatTimestamp(reading.timestamp)),
    datasets: [{
      label: "Avstånd",
      data: validDistanceReadings.map((reading) => reading.distanceCm!),
      borderColor: "#36d6c1",
      backgroundColor: "rgba(54, 214, 193, 0.16)",
      pointBackgroundColor: "#36d6c1",
      fill: true,
    }],
  };
  const legacyChartData = {
    labels: selectedTelemetries.map((reading) => formatTimestamp(reading.timestamp)),
    datasets: [
      {
        label: "Temperatur (°C)",
        data: selectedTelemetries.map((reading) => isFiniteMeasurement(reading.temperature) ? reading.temperature : null),
        borderColor: "#f3a991",
        backgroundColor: "rgba(243, 169, 145, 0.18)",
        yAxisID: "y",
        spanGaps: false,
      },
      {
        label: "Luftfuktighet (%)",
        data: selectedTelemetries.map((reading) => isFiniteMeasurement(reading.humidity) ? reading.humidity : null),
        borderColor: "#a7d9b8",
        backgroundColor: "rgba(167, 217, 184, 0.18)",
        yAxisID: "y1",
        spanGaps: false,
      },
    ],
  };

  async function createDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const deviceId = newDeviceId.trim();
    if (!deviceId || !user?.userId) {
      setNotice({ kind: "error", text: "Ange ett enhets-ID och kontrollera inloggningen." });
      return;
    }
    setCreateBusy(true);
    setNotice(null);
    try {
      const result = await client.models.Devices.create({
        device_id: deviceId,
        owner: user.userId,
        device_type: newDeviceType,
      });
      checkErrors(result.errors);
      setNewDeviceId("");
      setSelectedOption(deviceId);
      setNotice({ kind: "success", text: "Enheten har registrerats." });
    } catch (error) {
      setNotice({ kind: "error", text: getErrorMessage(error) });
    } finally {
      setCreateBusy(false);
    }
  }

  async function deleteDevice(deviceId: string) {
    if (!window.confirm("Ta bort enheten " + deviceId + "? Den här åtgärden kan inte ångras.")) return;
    setDeleteBusy(deviceId);
    setNotice(null);
    try {
      const result = await client.models.Devices.delete({ device_id: deviceId });
      checkErrors(result.errors);
      if (selectedOption === deviceId) setSelectedOption("");
      setNotice({ kind: "success", text: "Enheten har tagits bort." });
    } catch (error) {
      setNotice({ kind: "error", text: getErrorMessage(error) });
    } finally {
      setDeleteBusy("");
    }
  }

  function showDevice(deviceId: string, destination: Page) {
    setSelectedOption(deviceId);
    setPage(destination);
    setNotice(null);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span><strong>SENTINEL</strong><small>IoT Monitoring System</small></span>
        </div>
        <nav className="side-nav" aria-label="Huvudnavigation">
          <button type="button" className={page === "overview" ? "nav-link active" : "nav-link"} aria-current={page === "overview" ? "page" : undefined} onClick={() => setPage("overview")}>
            <span aria-hidden="true">▦</span> Översikt
          </button>
          <button type="button" className={page === "devices" ? "nav-link active" : "nav-link"} aria-current={page === "devices" ? "page" : undefined} onClick={() => setPage("devices")}>
            <span aria-hidden="true">▤</span> Enheter
          </button>
          <button type="button" className={page === "settings" ? "nav-link active" : "nav-link"} aria-current={page === "settings" ? "page" : undefined} onClick={() => setPage("settings")}>
            <span aria-hidden="true">⚙</span> Inställningar
          </button>
        </nav>
        <div className="sidebar-foot">
          <span className="sidebar-foot-label">ANSLUTEN MILJÖ</span>
          <strong>AWS IoT Core</strong>
          <small>MQTT över TLS · Amplify Gen 2</small>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <p className="eyebrow">SENTINEL / {page === "overview" ? "ÖVERSIKT" : page === "devices" ? "ENHETER" : "INSTÄLLNINGAR"}</p>
            <h1>{page === "overview" ? "Övervakningsöversikt" : page === "devices" ? "Enheter" : "Inställningar"}</h1>
            <p className="topbar-subtitle">Realtidsdata från dina anslutna sensorer</p>
          </div>
          <div className="topbar-actions">
            <label className="device-picker" htmlFor="selected-device">
              <span>Vald enhet</span>
              <select id="selected-device" value={selectedDeviceId} onChange={(event) => setSelectedOption(event.target.value)} disabled={!devices.length}>
                {!devices.length && <option value="">Ingen enhet</option>}
                {devices.map((device) => <option key={device.device_id} value={device.device_id}>{device.device_id}</option>)}
              </select>
            </label>
            <button className="button subtle sign-out" type="button" onClick={() => signOut()}>Logga ut</button>
          </div>
        </header>

        <main className="content">
          {notice && <div className={"notice " + notice.kind} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}<button type="button" aria-label="Stäng meddelande" onClick={() => setNotice(null)}>×</button></div>}
          {devicesError && <div className="notice error" role="alert">Kunde inte läsa enheter: {devicesError}</div>}
          {telemetryError && <div className="notice error" role="alert">Kunde inte läsa telemetri: {telemetryError}</div>}

          {page === "overview" && (
            <>
              <section className="metric-grid" aria-label="Viktiga mätvärden">
                <article className="metric-card featured">
                  <span className="metric-label">Senaste avstånd</span>
                  <strong className="metric-value">{latestDistance === null ? "—" : distanceFormatter.format(latestDistance) + " cm"}</strong>
                  <span className="metric-detail">{latestDistance === null ? "Ingen giltig avståndsmätning" : "Senaste giltiga HC-SR04-mätning"}</span>
                </article>
                <article className="metric-card">
                  <span className="metric-label">Sändningsintervall</span>
                  <strong className="metric-value">{reportedMs === null ? "Okänt" : reportedMs / 1000 + " s"}</strong>
                  <span className="metric-detail">{desiredMs !== null && desiredMs !== reportedMs ? "Önskat: " + desiredMs / 1000 + " s · väntar på bekräftelse" : "Rapporterat från Device Shadow"}</span>
                </article>
                <article className="metric-card">
                  <span className="metric-label">Senaste telemetri</span>
                  <strong className="metric-value metric-date">{telemetryLoading ? "Läser in…" : lastSeen}</strong>
                  <span className="metric-detail">Lokal tid</span>
                </article>
                <article className="metric-card">
                  <span className="metric-label">Enhetsstatus</span>
                  <strong className={"metric-value status-value status-" + status}><span className="status-dot" aria-hidden="true" />{status.charAt(0).toUpperCase() + status.slice(1)}</strong>
                  <span className="metric-detail">Från enhetens statusfält, inte telemetrin</span>
                </article>
              </section>

              <div className="overview-grid">
                <div className="chart-column">
                  <section className="panel chart-panel" aria-labelledby="distance-heading">
                    <div className="panel-heading">
                      <div>
                        <p className="eyebrow">SENSORHISTORIK</p>
                        <h2 id="distance-heading">Avstånd över tid</h2>
                        <p className="muted">HC-SR04 · {selectedDeviceId || "Ingen enhet vald"}</p>
                      </div>
                      <span className="unit-chip">cm</span>
                    </div>
                    {telemetryLoading ? (
                      <div className="chart-empty" role="status">Läser in mätvärden…</div>
                    ) : validDistanceReadings.length ? (
                      <div className="chart-wrap"><Line options={distanceChartOptions} data={distanceChartData} /></div>
                    ) : (
                      <div className="chart-empty">Inga giltiga avståndsmätningar för den valda enheten.</div>
                    )}
                  </section>
                  {hasLegacyMeasurements && (
                    <section className="panel chart-panel legacy-panel" aria-labelledby="legacy-heading">
                      <div className="panel-heading">
                        <div><p className="eyebrow">ÄLDRE MÄTDATA</p><h2 id="legacy-heading">Temperatur och luftfuktighet</h2></div>
                      </div>
                      <div className="chart-wrap compact"><Line options={legacyChartOptions} data={legacyChartData} /></div>
                    </section>
                  )}
                </div>
                <div className="details-column">
                  <section className="panel detail-panel" aria-labelledby="sensor-heading">
                    <div className="panel-heading"><div><p className="eyebrow">ENHETSPROFIL</p><h2 id="sensor-heading">Sensor och anslutning</h2></div></div>
                    {selectedDevice ? (
                      <dl className="detail-list">
                        <div><dt>Enhets-ID</dt><dd className="mono">{selectedDevice.device_id}</dd></div>
                        <div><dt>Typ</dt><dd>{selectedDevice.device_type === "esp32" ? "Arduino Nano ESP32" : "Väderstation"}</dd></div>
                        <div><dt>Sensor</dt><dd>{selectedDevice.device_type === "esp32" ? "HC-SR04 ultraljud" : "Extern väderkälla"}</dd></div>
                        {selectedDevice.device_type === "esp32" && <div><dt>Anslutning</dt><dd>TRIG D2 · ECHO D3</dd></div>}
                        <div><dt>Dataväg</dt><dd>MQTT/TLS → AWS IoT Core</dd></div>
                      </dl>
                    ) : <p className="empty-copy">{devicesLoading ? "Läser in enheter…" : "Registrera en enhet för att se sensordetaljer."}</p>}
                  </section>
                  <section className="panel readings-panel" aria-labelledby="readings-heading">
                    <div className="panel-heading"><div><p className="eyebrow">SENASTE HÄNDELSER</p><h2 id="readings-heading">Avståndsmätningar</h2></div></div>
                    {validDistanceReadings.length ? (
                      <ol className="reading-list">
                        {validDistanceReadings.slice(-5).reverse().map((reading) => (
                          <li key={reading.device_id + "-" + reading.timestamp}>
                            <span>{formatTimestamp(reading.timestamp)}</span>
                            <strong>{distanceFormatter.format(reading.distanceCm!)} cm</strong>
                          </li>
                        ))}
                      </ol>
                    ) : <p className="empty-copy">Inga giltiga mätningar att visa.</p>}
                  </section>
                </div>
              </div>
            </>
          )}

          {page === "devices" && (
            <div className="devices-grid">
              <section className="panel" aria-labelledby="devices-heading">
                <div className="panel-heading"><div><p className="eyebrow">REGISTRERADE ENHETER</p><h2 id="devices-heading">Mina enheter</h2></div><span className="unit-chip">{devices.length}</span></div>
                {devicesLoading ? <p className="empty-copy" role="status">Läser in enheter…</p> : devices.length ? (
                  <div className="device-list">
                    {devices.map((device) => {
                      const readings = readingsForDevice(telemetries, device.device_id);
                      const last = readings[readings.length - 1];
                      const deviceStatus = connectionState(device.status);
                      return (
                        <article className="device-row" key={device.device_id}>
                          <div className="device-row-main">
                            <strong className="mono">{device.device_id}</strong>
                            <span>{device.device_type === "esp32" ? "Arduino Nano ESP32 · HC-SR04" : "Väderstation"}</span>
                            <small>Senaste telemetri: {last ? formatTimestamp(last.timestamp) : "Ingen ännu"}</small>
                          </div>
                          <div className="device-row-actions">
                            <span className={"status-chip status-" + deviceStatus}>{deviceStatus}</span>
                            <button className="button subtle" type="button" onClick={() => showDevice(device.device_id, "overview")}>Visa data</button>
                            <button className="button subtle" type="button" onClick={() => showDevice(device.device_id, "settings")}>Inställningar</button>
                            <button className="button danger" type="button" disabled={deleteBusy === device.device_id} onClick={() => void deleteDevice(device.device_id)}>
                              {deleteBusy === device.device_id ? "Tar bort…" : "Ta bort"}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : <p className="empty-copy">Inga enheter registrerade ännu. Lägg till din första enhet här bredvid.</p>}
              </section>
              <section className="panel add-device-panel" aria-labelledby="add-device-heading">
                <div className="panel-heading"><div><p className="eyebrow">NY ANSLUTNING</p><h2 id="add-device-heading">Lägg till enhet</h2></div></div>
                <p className="muted">Registrera en enhet för att samla dess telemetri på din dashboard.</p>
                <form className="form-stack" onSubmit={createDevice}>
                  <label htmlFor="new-device-id">Enhets-ID</label>
                  <input id="new-device-id" value={newDeviceId} onChange={(event) => setNewDeviceId(event.target.value)} required placeholder="Till exempel enhetens Thing Name" />
                  <small className="muted">För en väderstation använder du SMHI:s stationsnummer.</small>
                  <label htmlFor="new-device-type">Enhetstyp</label>
                  <select id="new-device-type" value={newDeviceType} onChange={(event) => setNewDeviceType(event.target.value)}>
                    <option value="esp32">ESP32</option>
                    <option value="weatherStation">Väderstation</option>
                  </select>
                  <button className="button primary" type="submit" disabled={createBusy}>{createBusy ? "Registrerar…" : "Lägg till enhet"}</button>
                </form>
              </section>
            </div>
          )}

          {page === "settings" && (
            selectedDevice ? (
              <>
                <div className="section-intro"><p className="eyebrow">VALD ENHET</p><h2 className="mono">{selectedDevice.device_id}</h2><p className="muted">Styr sändningsintervall och aviseringar för den här enheten.</p></div>
                <SettingsPanel key={selectedDevice.device_id} device={selectedDevice} onNotice={setNotice} />
              </>
            ) : <section className="panel"><p className="empty-copy">{devicesLoading ? "Läser in enheter…" : "Registrera en enhet innan du ändrar inställningar."}</p></section>
          )}
        </main>
        <footer className="app-footer">SENTINEL · IoT Distance Monitoring System</footer>
      </div>
    </div>
  );
}

export default App;
