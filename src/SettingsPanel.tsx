import { useState } from "react";
import type { FormEvent } from "react";
import type { Schema } from "../amplify/data/resource";
import { generateClient } from "aws-amplify/data";
import { checkErrors, getErrorMessage, parseIntervalSeconds, shadowIntervalMs } from "./dashboard";
import type { Notice } from "./dashboard";

type Device = Schema["Devices"]["type"];
const client = generateClient<Schema>();
const quickIntervals = [1, 5, 10, 30, 60, 120, 300] as const;

export default function SettingsPanel({ device, onNotice }: { device: Device; onNotice: (notice: Notice) => void }) {
  const [intervalDraft, setIntervalDraft] = useState(() => {
    const currentMs = shadowIntervalMs(device.shadow_desired) ?? shadowIntervalMs(device.shadow_reported);
    return currentMs !== null && Number.isInteger(currentMs / 1000) ? String(currentMs / 1000) : "60";
  });
  const [webhookDraft, setWebhookDraft] = useState("");
  const [shadowBusy, setShadowBusy] = useState(false);
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [shadowError, setShadowError] = useState("");
  const [webhookError, setWebhookError] = useState("");
  const desiredMs = shadowIntervalMs(device.shadow_desired);
  const reportedMs = shadowIntervalMs(device.shadow_reported);
  const draftSeconds = parseIntervalSeconds(intervalDraft);

  async function saveInterval(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const seconds = parseIntervalSeconds(intervalDraft);
    if (seconds === null) {
      setShadowError("Ange ett helt antal sekunder från 1 till 3600.");
      return;
    }
    setShadowError("");
    setShadowBusy(true);
    try {
      const result = await client.mutations.UpdateDeviceShadow({
        device_id: device.device_id,
        sendInterval: seconds,
      });
      checkErrors(result.errors);
      onNotice({ kind: "success", text: "Nytt intervall skickat till Device Shadow." });
    } catch (error) {
      setShadowError(getErrorMessage(error));
    } finally {
      setShadowBusy(false);
    }
  }

  async function saveWebhook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = webhookDraft.trim();
    if (!url) {
      setWebhookError("Ange en webhookadress eller använd Ta bort adress.");
      return;
    }
    setWebhookError("");
    setWebhookBusy(true);
    try {
      const result = await client.models.Devices.update({
        device_id: device.device_id,
        webhook_url: url,
      });
      checkErrors(result.errors);
      setWebhookDraft("");
      onNotice({ kind: "success", text: "Webhookadressen har sparats." });
    } catch {
      setWebhookError("Kunde inte spara webhookadressen. Försök igen.");
    } finally {
      setWebhookBusy(false);
    }
  }

  async function clearWebhook() {
    setWebhookError("");
    setWebhookBusy(true);
    try {
      const result = await client.models.Devices.update({
        device_id: device.device_id,
        webhook_url: "",
      });
      checkErrors(result.errors);
      setWebhookDraft("");
      onNotice({ kind: "success", text: "Webhookadressen har tagits bort." });
    } catch {
      setWebhookError("Kunde inte ta bort webhookadressen. Försök igen.");
    } finally {
      setWebhookBusy(false);
    }
  }

  async function toggleWebhook(field: "webhook_telemetry_enabled" | "webhook_status_enabled", checked: boolean) {
    setWebhookError("");
    setWebhookBusy(true);
    try {
      const result = field === "webhook_telemetry_enabled"
        ? await client.models.Devices.update({ device_id: device.device_id, webhook_telemetry_enabled: checked })
        : await client.models.Devices.update({ device_id: device.device_id, webhook_status_enabled: checked });
      checkErrors(result.errors);
      onNotice({ kind: "success", text: "Webhookinställningen har uppdaterats." });
    } catch {
      setWebhookError("Kunde inte uppdatera webhookinställningen. Försök igen.");
    } finally {
      setWebhookBusy(false);
    }
  }

  return (
    <div className="settings-grid">
      <section className="panel settings-panel" aria-labelledby="shadow-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Enhetsstyrning</p>
            <h2 id="shadow-heading">Device Shadow</h2>
          </div>
          <span className="panel-icon" aria-hidden="true">◉</span>
        </div>
        {device.device_type === "esp32" ? (
          <>
            <p className="muted">Sändningsintervallet skickas till enhetens önskade tillstånd. Rapporterat värde visar vad enheten senast bekräftade.</p>
            <div className="shadow-values">
              <div><span>Önskat</span><strong>{desiredMs === null ? "Okänt" : desiredMs / 1000 + " s"}</strong></div>
              <div><span>Rapporterat</span><strong>{reportedMs === null ? "Okänt" : reportedMs / 1000 + " s"}</strong></div>
            </div>
            {desiredMs !== null && desiredMs !== reportedMs && (
              <p className="inline-note">Väntar på att enheten ska rapportera det önskade intervallet.</p>
            )}
            <form className="form-stack" onSubmit={saveInterval} noValidate aria-busy={shadowBusy}>
              <label htmlFor="send-interval">Nytt sändningsintervall (sekunder)</label>
              <div className="quick-choices" role="group" aria-label="Snabbval för sändningsintervall">
                {quickIntervals.map((seconds) => (
                  <button
                    key={seconds}
                    type="button"
                    className="quick-choice"
                    aria-pressed={intervalDraft === String(seconds)}
                    disabled={shadowBusy}
                    onClick={() => { setIntervalDraft(String(seconds)); setShadowError(""); }}
                  >
                    {seconds} s
                  </button>
                ))}
              </div>
              <div className="form-row">
                <input
                  id="send-interval"
                  type="number"
                  min="1"
                  max="3600"
                  step="1"
                  inputMode="numeric"
                  value={intervalDraft}
                  onChange={(event) => { setIntervalDraft(event.target.value); setShadowError(""); }}
                  placeholder="1–3600"
                  disabled={shadowBusy}
                  aria-invalid={Boolean(shadowError)}
                  aria-describedby={shadowError ? "interval-error" : "interval-help"}
                />
                <button className="button primary" type="submit" disabled={shadowBusy}>
                  {shadowBusy ? "Skickar…" : "Spara intervall"}
                </button>
              </div>
              <small id="interval-help" className="muted">1–3600 hela sekunder. 60 s är förvalt när inget intervall är känt. Shadow lagrar millisekunder.</small>
              {draftSeconds !== null && draftSeconds < 30 && (
                <p className="cost-note" role="note">Korta intervall ger fler AWS-operationer och eventuella webhook-anrop.</p>
              )}
              {shadowError && <p id="interval-error" className="form-error" role="alert">{shadowError}</p>}
            </form>
          </>
        ) : (
          <p className="empty-copy">Intervallstyrning är tillgänglig för ESP32-enheter.</p>
        )}
      </section>

      <section className="panel settings-panel" aria-labelledby="webhook-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Aviseringar</p>
            <h2 id="webhook-heading">Webhook</h2>
          </div>
          <span className="panel-icon" aria-hidden="true">↗</span>
        </div>
        <p className="muted">Adressen visas inte i klartext. Skriv en ny adress för att ersätta den sparade.</p>
        <p className="saved-state">{device.webhook_url ? "Adress sparad" : "Ingen adress sparad"}</p>
        <form className="form-stack" onSubmit={saveWebhook}>
          <label htmlFor="webhook-url">Ny webhookadress</label>
          <input
            id="webhook-url"
            type="password"
            autoComplete="off"
            value={webhookDraft}
            onChange={(event) => { setWebhookDraft(event.target.value); setWebhookError(""); }}
            placeholder="Ange en ny adress"
          />
          <div className="form-actions">
            <button className="button primary" type="submit" disabled={webhookBusy}>
              {webhookBusy ? "Sparar…" : "Spara adress"}
            </button>
            {device.webhook_url && (
              <button className="button subtle" type="button" onClick={clearWebhook} disabled={webhookBusy}>
                Ta bort adress
              </button>
            )}
          </div>
        </form>
        <div className="setting-toggles">
          <label className="toggle-row">
            <span><strong>Telemetri</strong><small>Skicka nya mätningar till webhooken</small></span>
            <input
              type="checkbox"
              checked={device.webhook_telemetry_enabled === true}
              disabled={webhookBusy}
              onChange={(event) => void toggleWebhook("webhook_telemetry_enabled", event.target.checked)}
            />
          </label>
          <label className="toggle-row">
            <span><strong>Enhetsstatus</strong><small>Skicka statusändringar till webhooken</small></span>
            <input
              type="checkbox"
              checked={device.webhook_status_enabled === true}
              disabled={webhookBusy}
              onChange={(event) => void toggleWebhook("webhook_status_enabled", event.target.checked)}
            />
          </label>
        </div>
        {webhookError && <p className="form-error" role="alert">{webhookError}</p>}
      </section>
    </div>
  );
}
