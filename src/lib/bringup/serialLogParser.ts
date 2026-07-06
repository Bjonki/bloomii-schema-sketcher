/**
 * Serial log parser — deterministic, paste/import only (no live serial in v1).
 *
 * Detects boot messages, firmware version, device id, Wi-Fi connect, RSSI,
 * sensor read ok/error, telemetry sent, reboot/brownout keywords, I2C scan
 * addresses and error codes.
 */

export interface SerialDetection {
  label: string;
  value: string;
}

export interface SerialLogParseResult {
  bootDetected: boolean;
  firmwareVersion: string | null;
  deviceId: string | null;
  wifiConnected: boolean;
  rssiDbm: number | null;
  sensorOkCount: number;
  sensorErrorCount: number;
  telemetrySent: boolean;
  rebootDetected: boolean;
  i2cAddresses: string[];
  errorCodes: string[];
  detections: SerialDetection[];
}

function firstMatch(text: string, re: RegExp): string | null {
  const m = re.exec(text);
  return m ? (m[1] ?? m[0]).trim() : null;
}

export function parseSerialLog(text: string): SerialLogParseResult {
  const t = text.replace(/\r\n?/g, "\n");
  const lower = t.toLowerCase();
  const detections: SerialDetection[] = [];
  const add = (label: string, value: string) => detections.push({ label, value });

  const bootDetected = /\b(boot|booting|reset reason|rst:|cpu start|entry 0x)\b/i.test(t);
  if (bootDetected) add("Boot", "boot message detected");

  const firmwareVersion = firstMatch(t, /(?:firmware|fw)[\s_]*(?:version|ver|v)?[:=\s]+v?([0-9]+\.[0-9]+(?:\.[0-9]+)?)/i);
  if (firmwareVersion) add("Firmware version", firmwareVersion);

  const deviceId = firstMatch(t, /device[\s_]*id[:=\s]+([A-Za-z0-9_\-]+)/i);
  if (deviceId) add("Device id", deviceId);

  const wifiConnected = /(wifi\s*connected|connected to|got ip|wl_connected|sta connected)/i.test(t);
  if (wifiConnected) add("Wi-Fi", "connected");

  const rssiRaw = firstMatch(t, /rssi[:=\s]+(-?\d{1,3})/i);
  const rssiDbm = rssiRaw !== null ? parseInt(rssiRaw, 10) : null;
  if (rssiDbm !== null) add("RSSI", `${rssiDbm} dBm`);

  const sensorOkCount = (lower.match(/sensor[^\n]*\bok\b/g) ?? []).length;
  const sensorErrorCount = (lower.match(/sensor[^\n]*(error|fail|nan|timeout)/g) ?? []).length;
  if (sensorOkCount) add("Sensor OK", `${sensorOkCount} line(s)`);
  if (sensorErrorCount) add("Sensor error", `${sensorErrorCount} line(s)`);

  const telemetrySent = /(telemetry\s*(sent|posted|published)|http\s*20\d|post\s+\/.*20\d|payload sent)/i.test(t);
  if (telemetrySent) add("Telemetry", "sent");

  const rebootDetected = /(brownout|reboot|watchdog|wdt|panic|guru meditation|rst:0x)/i.test(t);
  if (rebootDetected) add("Reboot/brownout", "keyword detected");

  const i2cAddresses = [...new Set((t.match(/0x[0-9a-fA-F]{2}/g) ?? []).map((a) => a.toLowerCase()))];
  if (i2cAddresses.length) add("I2C addresses", i2cAddresses.join(", "));

  const errorCodes = [...new Set([...t.matchAll(/error[:=\s]+([A-Za-z0-9_\-]+)/gi)].map((m) => m[1]))].slice(0, 20);
  if (errorCodes.length) add("Error codes", errorCodes.join(", "));

  return {
    bootDetected,
    firmwareVersion,
    deviceId,
    wifiConnected,
    rssiDbm,
    sensorOkCount,
    sensorErrorCount,
    telemetrySent,
    rebootDetected,
    i2cAddresses,
    errorCodes,
    detections,
  };
}

/** One-line summary of a parsed log. */
export function summarizeSerialLog(result: SerialLogParseResult): string {
  const parts: string[] = [];
  if (result.bootDetected) parts.push("boot");
  if (result.firmwareVersion) parts.push(`fw ${result.firmwareVersion}`);
  if (result.wifiConnected) parts.push("wifi");
  if (result.rssiDbm !== null) parts.push(`rssi ${result.rssiDbm}`);
  if (result.telemetrySent) parts.push("telemetry");
  if (result.rebootDetected) parts.push("reboot!");
  if (result.sensorErrorCount) parts.push(`${result.sensorErrorCount} sensor err`);
  return parts.length ? parts.join(" · ") : "no known markers detected";
}
