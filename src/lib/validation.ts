import type { Block, Project, ValidationResult, ValidationSeverity } from "@/types/schema";

/**
 * Validation engine — 32 rules across four severities (info | warning | error |
 * critical). Heuristics to catch mistakes + MVP scope creep before expert review.
 * They are NOT a substitute for a qualified electronics engineer.
 */

const ADC2_PINS = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27];

const NEG = /(no|not|without|exclude|excluded|avoid|never|forbid|forbidden)\s*[-:—]?\s*$/;

function keywordHit(haystack: string, keyword: string): boolean {
  const hay = haystack.toLowerCase();
  const kw = keyword.toLowerCase();
  let idx = hay.indexOf(kw);
  while (idx !== -1) {
    const before = hay.slice(Math.max(0, idx - 16), idx);
    if (!NEG.test(before)) return true;
    idx = hay.indexOf(kw, idx + kw.length);
  }
  return false;
}

function blockText(b: Block): string {
  return [b.name, b.description ?? "", b.notes ?? "", ...b.layoutHints, ...b.schematicHints, ...b.candidateComponents].join(" ");
}

export function validateProject(project: Project): ValidationResult[] {
  const results: ValidationResult[] = [];
  const active = project.blocks.filter((b) => b.status !== "excluded");
  const byId = (id: string) => project.blocks.find((b) => b.id === id);
  const mcus = active.filter((b) => b.category === "mcu");
  const mcu = mcus[0];

  const push = (
    id: string,
    severity: ValidationSeverity,
    title: string,
    message: string,
    recommendation: string,
    relatedBlockIds: string[] = [],
    relatedNetIds: string[] = [],
  ) => {
    results.push({ id, severity, title, message, recommendation, relatedBlockIds, relatedNetIds });
  };

  // 1. Missing MCU
  if (mcus.length === 0) {
    push("mcu_missing", "critical", "No MCU", "No main MCU block found.", "Add an ESP32-class MCU block.");
  }

  // 2. Missing USB-C power input
  const usb = active.find((b) => b.id === "usb_power" || (b.category === "power" && /usb/i.test(b.name)));
  if (!usb) {
    push("usb_missing", "critical", "No USB-C input", "No USB-C power input block found.", "Add a USB-C power input block.");
  }

  // 3. Missing 3.3V rail
  const has3v3 =
    project.powerRails.some((r) => /3\.?3/.test(r.voltage)) ||
    project.nets.some((n) => n.signalClass === "power" && /3\.?3/.test(n.voltage ?? ""));
  if (!has3v3) {
    push("no_3v3", "critical", "No 3.3V rail", "No 3.3V logic rail found.", "Add a 3.3V regulator output rail/net.");
  }

  // 4. Missing common GND
  if (!project.nets.some((n) => n.signalClass === "ground")) {
    push("no_gnd", "critical", "No common ground", "No ground net found.", "Add a shared GND net across all blocks.");
  }

  // 5. USB-C missing CC resistor note
  if (usb) {
    const t = blockText(usb).toLowerCase();
    if (!(/cc/.test(t) && /resist|5\.1k|pull/.test(t))) {
      push("usb_cc", "warning", "USB-C CC resistors", "USB-C input has no CC resistor note.", "Add 5.1k CC pull-downs so the device is detected as a sink.", [usb.id]);
    }
  }

  // 6. Regulator missing ESP32 peak-current note
  const reg = active.find((b) => b.category === "regulation");
  if (reg && !/peak|wi-?fi|burst|500\s*ma/i.test(blockText(reg))) {
    push("reg_peak", "warning", "Regulator sizing", "3.3V regulator has no ESP32 peak-current note.", "Size the regulator for ~500 mA Wi-Fi bursts + bulk caps.", [reg.id]);
  }

  // 7. ESP32 missing debug/programming header connection
  if (mcu) {
    const debugLinked = project.nets.some(
      (n) => (n.sourceBlockId === mcu.id && n.targetBlockIds.some((t) => byId(t)?.category === "debug")) ||
        (n.targetBlockIds.includes(mcu.id) && byId(n.sourceBlockId)?.category === "debug"),
    );
    if (!debugLinked) {
      push("no_debug", "critical", "No debug access", "ESP32 has no programming/debug header connection.", "Wire TX/RX/EN/IO0 to a debug header.", [mcu.id]);
    }
  }

  // 8. ESP32 missing antenna keepout note
  if (mcu) {
    const constraintText = project.layoutConstraints.map((c) => c.text).join(" ");
    if (!/antenna|keepout/i.test(`${blockText(mcu)} ${constraintText}`)) {
      push("antenna_keepout", "error", "Antenna keepout", "No antenna keepout note for the Wi-Fi MCU.", "Add an antenna keepout constraint (no copper/metal/cables nearby).", [mcu.id]);
    }
  }

  // 9. Temp/RH in same zone as regulator or MCU
  const temp = active.find((b) => b.id === "temp_humidity" || (/temp|humid/i.test(b.name) && b.category === "sensor"));
  if (temp) {
    const clash = active.find((b) => b.id !== temp.id && b.zone === temp.zone && (b.category === "regulation" || b.category === "mcu"));
    if (clash) {
      push("temp_zone", "warning", "Sensor heat zone", "Temp/RH sensor shares a zone with the MCU/regulator.", "Move it to the sensor zone.", [temp.id, clash.id]);
    }
    // 10. Temp/RH missing airflow/splash note
    if (!/airflow|splash|vent|condensation/i.test(blockText(temp))) {
      push("temp_airflow", "warning", "Sensor airflow", "Temp/RH sensor has no airflow/splash note.", "Note airflow + splash protection for the sensor.", [temp.id]);
    }
  }

  // 11. Light sensor missing optical exposure note
  const light = active.find((b) => b.id === "light_sensor" || (/light|lux/i.test(b.name) && b.category === "sensor"));
  if (light && !/window|optical|exposure|lens/i.test(blockText(light))) {
    push("light_optical", "warning", "Light exposure", "Light sensor has no optical-exposure note.", "Note the enclosure window / optical path.", [light.id]);
  }

  // 12. I2C bus missing pullups
  const i2cNets = project.nets.filter((n) => n.signalClass === "i2c");
  if (i2cNets.length > 0) {
    const hasPullups =
      active.some((b) => b.category === "passives" && /pull/i.test(b.name + " " + (b.description ?? ""))) ||
      i2cNets.some((n) => /pull.?up/i.test(`${n.notes ?? ""}`));
    if (!hasPullups) {
      push("i2c_pullups", "error", "I2C pull-ups", "I2C bus has no pull-ups.", "Add 4.7k pull-ups to 3V3 on SDA/SCL.");
    }
  }

  // 13. Soil probe directly to ADC without protection/filter
  const directSoil = project.nets.find((n) => {
    const src = byId(n.sourceBlockId);
    if (n.signalClass !== "analog") return false;
    const goesToMcu = n.targetBlockIds.some((t) => byId(t)?.category === "mcu");
    return src?.category === "connector" && goesToMcu;
  });
  if (directSoil) {
    push("soil_direct", "critical", "Unprotected soil ADC", "Soil probe signal reaches the ADC without a protection/filter block.", "Insert a series R + RC filter + ESD clamp between the probe and the ADC.", [], [directSoil.id]);
  }

  // 14. Soil ADC uses ADC2 while Wi-Fi enabled
  const soilPin = project.pinMap.find((p) => /soil/i.test(`${p.function} ${p.connectedToBlockId ?? ""}`) || p.connectedToBlockId === "soil_protection");
  if (soilPin) {
    const m = soilPin.mcuPin.match(/gpio\s*(\d+)/i);
    if (m && ADC2_PINS.includes(Number(m[1])) && !/adc1/i.test(soilPin.constraints ?? "")) {
      push("adc2_soil", "error", "ADC2 with Wi-Fi", `Soil ADC uses ${soilPin.mcuPin} (ADC2) — unusable while Wi-Fi is active.`, "Use an ADC1 pin (GPIO32–39).");
    }
  }

  // 15/16/17. Soil connector pins
  const soilConn = active.find((b) => b.id === "soil_connector" || (b.category === "connector" && /soil|probe/i.test(b.name)));
  if (soilConn) {
    if (!soilConn.ports.some((p) => p.electricalType === "ground")) {
      push("soil_no_gnd", "critical", "Soil connector GND", "Soil connector has no ground pin.", "Add a GND pin to the probe connector.", [soilConn.id]);
    }
    if (!soilConn.ports.some((p) => p.electricalType === "analog" || /sig/i.test(p.label))) {
      push("soil_no_signal", "critical", "Soil connector signal", "Soil connector has no signal pin.", "Add the probe signal pin.", [soilConn.id]);
    }
    if (!soilConn.ports.some((p) => p.electricalType === "power") && !/passive/i.test(blockText(soilConn))) {
      push("soil_no_power", "warning", "Soil connector power", "Soil connector has no power pin and no passive-probe note.", "Add probe power or note the probe is passive.", [soilConn.id]);
    }
  }

  // 18. Missing status LED
  if (!active.some((b) => b.id === "status_led" || b.category === "user_output")) {
    push("no_led", "warning", "No status LED", "No status LED found.", "Add a status LED for basic feedback.");
  }

  // 19. Missing pair/reset button
  if (!active.some((b) => b.id === "button" || b.category === "user_input")) {
    push("no_button", "warning", "No button", "No pair/reset button found.", "Add a pair/reset button.");
  }

  // 20. Missing UART TX/RX debug access
  const hasTx = project.nets.some((n) => n.signalClass === "uart" && /tx/i.test(n.name));
  const hasRx = project.nets.some((n) => n.signalClass === "uart" && /rx/i.test(n.name));
  if (!hasTx || !hasRx) {
    push("no_uart", "error", "No UART debug", "Missing UART TX/RX debug access.", "Expose UART TX and RX to the debug header.");
  }

  // 21–25. Required test points
  const tpChecks: { id: string; label: string; re: RegExp }[] = [
    { id: "tp_5v", label: "5V", re: /5\s*v|vbus/i },
    { id: "tp_3v3", label: "3.3V", re: /3\.?3|3v3/i },
    { id: "tp_gnd", label: "GND", re: /gnd|ground/i },
    { id: "tp_soil", label: "soil ADC", re: /soil|adc/i },
    { id: "tp_i2c", label: "I2C SDA/SCL", re: /sda|scl/i },
  ];
  for (const c of tpChecks) {
    if (!project.testPoints.some((t) => c.re.test(`${t.label} ${t.signal}`))) {
      push(`no_${c.id}`, "warning", `No ${c.label} test point`, `Missing test point for ${c.label}.`, `Add a ${c.label} test point.`);
    }
  }

  // 26/30. Hard-excluded / forbidden feature present as a required block
  const forbidden = ["camera", "ph sensor", "ec sensor", "co2", "co₂", "nutrient", "valve", "fan control", "grow light", "relay", "mains", "actuator"];
  for (const b of active) {
    if (b.status !== "required" && b.category !== "note") continue;
    const text = blockText(b);
    for (const kw of forbidden) {
      if (keywordHit(text, kw)) {
        const critical = /relay|mains/.test(kw);
        push(`forbidden_${b.id}_${kw.replace(/\W+/g, "")}`, critical ? "critical" : "critical", "Forbidden feature", `Forbidden MVP feature "${kw}" in block "${b.name}".`, "Remove excluded/forbidden features from the MVP.", [b.id]);
        break;
      }
    }
  }

  // 27/28/29. Deferred features present (charger/solar/pods)
  const deferMap: { kw: string; label: string }[] = [
    { kw: "charger", label: "battery charger" },
    { kw: "solar", label: "solar charging" },
    { kw: "smart pod", label: "wireless smart pods" },
    { kw: "gateway", label: "gateway" },
  ];
  const designText = active.map(blockText).join(" \n ");
  for (const d of deferMap) {
    if (keywordHit(designText, d.kw)) {
      push(`defer_${d.kw.replace(/\W+/g, "")}`, "warning", "Deferred feature", `Deferred feature "${d.label}" detected.`, "Defer to a future revision; keep the MVP simple.");
    }
  }

  // 31. No greenhouse environmental risk notes
  if (!project.risks.some((r) => /humid|condensation|greenhouse|sun|temperature|environment|wi-?fi/i.test(`${r.title} ${r.description}`))) {
    push("no_env_risk", "warning", "No environment risks", "No greenhouse environmental risk notes.", "Capture humidity, condensation, sun and Wi-Fi risks.");
  }

  // 32. No expert-review questions
  if (project.reviewQuestions.length === 0) {
    push("no_review_q", "warning", "No review questions", "No expert-review questions defined.", "Add questions for your hardware reviewer.");
  }

  const order: Record<ValidationSeverity, number> = { critical: 0, error: 1, warning: 2, info: 3 };
  return results.sort((a, b) => order[a.severity] - order[b.severity]);
}

export function summarizeValidation(results: ValidationResult[]): Record<ValidationSeverity, number> {
  return results.reduce(
    (acc, r) => {
      acc[r.severity] += 1;
      return acc;
    },
    { critical: 0, error: 0, warning: 0, info: 0 } as Record<ValidationSeverity, number>,
  );
}
