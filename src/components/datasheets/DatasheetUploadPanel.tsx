import { useRef, useState } from "react";
import { Upload, Loader2 } from "lucide-react";
import { SectionCard, Field, Select, TextInput, Button } from "@/components/ui";
import { ROLE_OPTIONS, type ComponentRole, type DatasheetClient } from "@/lib/datasheets";

/** Upload a datasheet/app note and (optionally) assign its component role. */
export function DatasheetUploadPanel({
  client,
  enabled,
  projectId,
  revision,
  onUploaded,
}: {
  client: DatasheetClient;
  enabled: boolean;
  projectId: string;
  revision: string;
  onUploaded: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [role, setRole] = useState<ComponentRole>("unknown");
  const [candidate, setCandidate] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [partNumber, setPartNumber] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !enabled) return;
    setUploading(true);
    setError(null);
    for (const file of Array.from(files)) {
      const res = await client.uploadDatasheet(file, {
        projectId,
        filename: file.name,
        componentRole: role,
        candidateComponentId: candidate.trim(),
        manufacturer: manufacturer.trim(),
        partNumber: partNumber.trim(),
        revisionId: revision,
        autoProcess: true,
      });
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
      title="Upload a datasheet"
      description="Only upload documents you own or are allowed to use. PDF, images, Markdown, text. Parsed + extracted automatically."
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Component role" hint="Leave 'Unknown' to let the app guess from the document.">
            <Select value={role} onChange={(v) => setRole(v as ComponentRole)} options={ROLE_OPTIONS} />
          </Field>
          <Field label="Target block id (optional)" hint="e.g. esp32, regulator, soil_connector">
            <TextInput value={candidate} onChange={(e) => setCandidate(e.target.value)} placeholder="candidate component id" />
          </Field>
          <Field label="Manufacturer (optional)">
            <TextInput value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} placeholder="e.g. Espressif" />
          </Field>
          <Field label="Part number (optional)">
            <TextInput value={partNumber} onChange={(e) => setPartNumber(e.target.value)} placeholder="e.g. ESP32-WROOM-32" />
          </Field>
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.md,.markdown,.txt"
          onChange={(e) => void upload(e.target.files)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => fileRef.current?.click()} disabled={!enabled || uploading}>
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {uploading ? "Uploading…" : "Upload datasheet"}
          </Button>
          {!enabled && <span className="text-xs text-slate-400">Enable cloud in the Cloud settings to upload.</span>}
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </SectionCard>
  );
}
