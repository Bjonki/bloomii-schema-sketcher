import { useRef, useState } from "react";
import { Upload, Loader2 } from "lucide-react";
import { SectionCard, Field, Select, TextInput, Button } from "@/components/ui";
import { DATASET_TYPE_OPTIONS, type DatasetType, type TestIntelClient } from "@/lib/testIntelligence";

/** Upload collected prototype test data (serial log, telemetry CSV/JSONL, logs). */
export function TestDataUpload({
  client,
  enabled,
  projectId,
  revision,
  onUploaded,
}: {
  client: TestIntelClient;
  enabled: boolean;
  projectId: string;
  revision: string;
  onUploaded: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [datasetType, setDatasetType] = useState<DatasetType>("serial_log");
  const [deviceId, setDeviceId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !enabled) return;
    setUploading(true);
    setError(null);
    for (const file of Array.from(files)) {
      const res = await client.uploadDataset(file, { projectId, filename: file.name, deviceId: deviceId.trim(), revisionId: revision, datasetType });
      if (!res.ok) {
        setError(res.error.message);
        break;
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    onUploaded();
  };

  return (
    <SectionCard
      title="Upload test data"
      description="Serial logs, telemetry CSV/JSONL, calibration / soil / Wi-Fi / power logs. Analyzed deterministically first; AI summary is optional and grounded."
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Dataset type">
            <Select value={datasetType} onChange={(v) => setDatasetType(v as DatasetType)} options={DATASET_TYPE_OPTIONS} />
          </Field>
          <Field label="Device id (optional)" hint="e.g. bench-unit-1">
            <TextInput value={deviceId} onChange={(e) => setDeviceId(e.target.value)} placeholder="device id" />
          </Field>
        </div>
        <input ref={fileRef} type="file" multiple className="hidden" accept=".log,.txt,.csv,.jsonl,.json,.md" onChange={(e) => void upload(e.target.files)} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => fileRef.current?.click()} disabled={!enabled || uploading}>
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {uploading ? "Uploading…" : "Upload data"}
          </Button>
          <span className="text-[11px] text-slate-400">.log, .txt, .csv, .jsonl. Dirty/partial data is handled gracefully.</span>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </SectionCard>
  );
}
