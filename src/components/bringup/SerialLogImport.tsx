import { useState } from "react";
import { ClipboardPaste, Paperclip } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, TextArea } from "@/components/ui";
import { parseSerialLog, summarizeSerialLog, type SerialLogParseResult } from "@/lib/bringup";

export function SerialLogImport() {
  const runs = useProjectStore((s) => s.bringupRuns);
  const devices = useProjectStore((s) => s.prototypeDevices);
  const currentRunId = useProjectStore((s) => s.currentBringupRunId);
  const addSerialLogToRun = useProjectStore((s) => s.addSerialLogToRun);

  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<SerialLogParseResult | null>(null);
  const [msg, setMsg] = useState("");

  const run = runs.find((r) => r.id === currentRunId);
  const device = run ? devices.find((d) => d.id === run.deviceId) : null;

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Paste a serial/boot log — it is parsed locally (no live serial). Attach it to the current run to keep it with the device history.</p>
      <TextArea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="rst:0x1 boot&#10;Device ID: BLOOMII-BENCH-001&#10;Firmware version: 0.1.0&#10;WiFi connected, got IP&#10;RSSI: -62&#10;telemetry sent 200" />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => setParsed(parseSerialLog(text))}><ClipboardPaste size={14} /> Parse</Button>
        <Button onClick={() => { if (run && text.trim()) { addSerialLogToRun(run.id, text); setMsg(`Attached to ${run.runCode} (${device?.deviceId ?? ""}).`); setText(""); setParsed(null); } else setMsg("No active run — create a run first."); }}><Paperclip size={14} /> Attach to run</Button>
        {msg && <span className="self-center text-xs text-greenhouse-700">{msg}</span>}
      </div>

      {parsed && (
        <Card className="p-3">
          <div className="mb-2 text-sm font-semibold text-slate-700">{summarizeSerialLog(parsed)}</div>
          <div className="flex flex-wrap gap-1.5">
            {parsed.detections.map((d, i) => (
              <span key={i} className="inline-flex items-center gap-1 rounded-full border border-greenhouse-100 bg-greenhouse-50 px-2 py-0.5 text-[11px] text-greenhouse-800">
                <span className="font-medium">{d.label}:</span> {d.value}
              </span>
            ))}
            {parsed.detections.length === 0 && <span className="text-xs text-slate-400">No known markers detected.</span>}
          </div>
          {parsed.rebootDetected && <div className="mt-2"><Badge tone="red">Reboot / brownout keyword present</Badge></div>}
        </Card>
      )}
    </div>
  );
}
