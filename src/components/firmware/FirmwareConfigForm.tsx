import { useProjectStore } from "@/store/useProjectStore";
import {
  FRAMEWORK_LABEL,
  TRANSPORT_LABEL,
  WIFI_MODE_LABEL,
  type FirmwareFramework,
  type LoggingLevel,
  type TelemetryTransport,
  type WifiMode,
} from "@/lib/firmware";
import { Card, Field, Select, TextInput, Toggle } from "@/components/ui";

const FRAMEWORK_OPTIONS = (Object.keys(FRAMEWORK_LABEL) as FirmwareFramework[]).map((v) => ({ value: v, label: FRAMEWORK_LABEL[v] }));
const WIFI_OPTIONS = (Object.keys(WIFI_MODE_LABEL) as WifiMode[]).map((v) => ({ value: v, label: WIFI_MODE_LABEL[v] }));
const TRANSPORT_OPTIONS = (Object.keys(TRANSPORT_LABEL) as TelemetryTransport[]).map((v) => ({ value: v, label: TRANSPORT_LABEL[v] }));
const LOG_OPTIONS: { value: LoggingLevel; label: string }[] = [
  { value: "error", label: "error" },
  { value: "warn", label: "warn" },
  { value: "info", label: "info" },
  { value: "debug", label: "debug" },
  { value: "verbose", label: "verbose" },
];

function numField(v: number): string {
  return v < 0 ? "" : String(v);
}

/** Edit the firmware config, pin map, framework and features. */
export function FirmwareConfigForm() {
  const config = useProjectStore((s) => s.firmwareConfig);
  const update = useProjectStore((s) => s.updateFirmwareConfig);
  const updatePins = useProjectStore((s) => s.updateFirmwarePins);
  const p = config.pins;
  const s = config.samplingIntervals;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Project & framework</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Target framework">
            <Select value={config.targetFramework} onChange={(v) => update({ targetFramework: v as FirmwareFramework })} options={FRAMEWORK_OPTIONS} />
          </Field>
          <Field label="Board target" hint="Exact ESP32 board">
            <TextInput value={config.boardTarget} onChange={(e) => update({ boardTarget: e.target.value })} />
          </Field>
          <Field label="Device name">
            <TextInput value={config.deviceName} onChange={(e) => update({ deviceName: e.target.value })} />
          </Field>
          <Field label="Firmware version">
            <TextInput value={config.firmwareVersion} onChange={(e) => update({ firmwareVersion: e.target.value })} />
          </Field>
          <Field label="Wi-Fi mode">
            <Select value={config.wifiMode} onChange={(v) => update({ wifiMode: v as WifiMode })} options={WIFI_OPTIONS} />
          </Field>
          <Field label="Telemetry transport">
            <Select value={config.telemetryTransport} onChange={(v) => update({ telemetryTransport: v as TelemetryTransport })} options={TRANSPORT_OPTIONS} />
          </Field>
          <Field label="Backend endpoint" hint="Placeholder — never commit real secrets">
            <TextInput value={config.backendEndpoint} onChange={(e) => update({ backendEndpoint: e.target.value })} />
          </Field>
          <Field label="Logging level">
            <Select value={config.loggingLevel} onChange={(v) => update({ loggingLevel: v as LoggingLevel })} options={LOG_OPTIONS} />
          </Field>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Pin map (GPIO)</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="I2C SDA">
            <TextInput type="number" value={numField(p.i2cSda)} onChange={(e) => updatePins({ i2cSda: Number(e.target.value) })} />
          </Field>
          <Field label="I2C SCL">
            <TextInput type="number" value={numField(p.i2cScl)} onChange={(e) => updatePins({ i2cScl: Number(e.target.value) })} />
          </Field>
          <Field label="Soil ADC" hint="ADC1 only (32–39)">
            <TextInput type="number" value={numField(p.soilAdc)} onChange={(e) => updatePins({ soilAdc: Number(e.target.value) })} />
          </Field>
          <Field label="Status LED">
            <TextInput type="number" value={numField(p.statusLed)} onChange={(e) => updatePins({ statusLed: Number(e.target.value) })} />
          </Field>
          <Field label="Pair button">
            <TextInput type="number" value={numField(p.pairButton)} onChange={(e) => updatePins({ pairButton: Number(e.target.value) })} />
          </Field>
          <Field label="UART TX">
            <TextInput type="number" value={numField(p.uartTx ?? -1)} onChange={(e) => updatePins({ uartTx: Number(e.target.value) })} />
          </Field>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Sampling intervals (minutes)</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Temp/RH">
            <TextInput type="number" value={s.tempHumidityMin} onChange={(e) => update({ samplingIntervals: { ...s, tempHumidityMin: Number(e.target.value) || 0 } })} />
          </Field>
          <Field label="Light">
            <TextInput type="number" value={s.lightMin} onChange={(e) => update({ samplingIntervals: { ...s, lightMin: Number(e.target.value) || 0 } })} />
          </Field>
          <Field label="Soil">
            <TextInput type="number" value={s.soilMin} onChange={(e) => update({ samplingIntervals: { ...s, soilMin: Number(e.target.value) || 0 } })} />
          </Field>
          <Field label="Heartbeat">
            <TextInput type="number" value={s.heartbeatMin} onChange={(e) => update({ samplingIntervals: { ...s, heartbeatMin: Number(e.target.value) || 0 } })} />
          </Field>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Features</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Toggle checked={config.enabledFeatures.rssiInTelemetry} onChange={(v) => update({ enabledFeatures: { ...config.enabledFeatures, rssiInTelemetry: v } })} label="RSSI in telemetry" />
          <Toggle checked={config.watchdogEnabled} onChange={(v) => update({ watchdogEnabled: v })} label="Watchdog" hint="Enable if feasible" />
          <Toggle checked={config.localBufferingEnabled} onChange={(v) => update({ localBufferingEnabled: v })} label="Local buffering" hint="Simple TODO" />
          <Toggle checked={config.otaEnabledFuture} onChange={(v) => update({ otaEnabledFuture: v })} label="OTA (future)" />
          <Toggle checked={config.sensors.soil.switchedProbePower} onChange={(v) => update({ sensors: { ...config.sensors, soil: { ...config.sensors.soil, switchedProbePower: v } } })} label="Switched probe power" />
          <Toggle checked={config.enabledFeatures.button} onChange={(v) => update({ enabledFeatures: { ...config.enabledFeatures, button: v } })} label="Pair/reset button" />
        </div>
      </Card>
    </div>
  );
}
