import { useRef, useState } from "react";
import { Upload, Loader2, Trash2, RefreshCw, Eye, FileText, X } from "lucide-react";
import { SectionCard, Card, Field, Select, TextInput, Button, Badge, type Tone } from "@/components/ui";
import {
  ARTIFACT_TYPE_LABELS,
  ARTIFACT_TYPE_OPTIONS,
  type IndexStatus,
  type KnowledgeArtifact,
  type KnowledgeArtifactType,
  type KnowledgeChunk,
  type KnowledgeClient,
  type ParseStatus,
} from "@/lib/knowledge";

const PARSE_TONE: Record<ParseStatus, Tone> = { not_parsed: "slate", parsing: "blue", parsed: "green", failed: "red" };
const INDEX_TONE: Record<IndexStatus, Tone> = { not_indexed: "slate", indexing: "blue", indexed: "green", failed: "red" };

/** Upload, browse, reindex, delete and inspect knowledge artifacts. */
export function ArtifactLibrary({
  client,
  enabled,
  projectId,
  revision,
  artifacts,
  loading,
  onChanged,
}: {
  client: KnowledgeClient;
  enabled: boolean;
  projectId: string;
  revision: string;
  artifacts: KnowledgeArtifact[];
  loading: boolean;
  onChanged: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [artifactType, setArtifactType] = useState<KnowledgeArtifactType>("datasheet");
  const [tags, setTags] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [chunksFor, setChunksFor] = useState<{ artifact: KnowledgeArtifact; chunks: KnowledgeChunk[] } | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !enabled) return;
    setUploading(true);
    setError(null);
    const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);
    for (const file of Array.from(files)) {
      const res = await client.uploadArtifact(file, {
        projectId,
        filename: file.name,
        artifactType,
        source: "uploaded",
        revisionId: revision,
        tags: tagList,
        autoIngest: true,
      });
      if (!res.ok) {
        setError(res.error.message);
        break;
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    onChanged();
  };

  const reindex = async (id: string) => {
    setBusyId(id);
    await client.ingestArtifact(id);
    setBusyId(null);
    onChanged();
  };

  const remove = async (id: string) => {
    if (!window.confirm("Remove this artifact from the knowledge lake? Its chunks will be deleted from the index.")) return;
    setBusyId(id);
    await client.deleteArtifact(id);
    setBusyId(null);
    onChanged();
  };

  const viewChunks = async (artifact: KnowledgeArtifact) => {
    setBusyId(artifact.id);
    const res = await client.getChunks(artifact.id);
    setBusyId(null);
    if (res.ok) setChunksFor({ artifact, chunks: res.value });
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Upload technical documents"
        description="Only upload documents you own or are allowed to use. Datasheets, app notes, sensor/connector/regulator docs, manufacturing guidelines, etc."
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Artifact type">
              <Select value={artifactType} onChange={(v) => setArtifactType(v as KnowledgeArtifactType)} options={ARTIFACT_TYPE_OPTIONS} />
            </Field>
            <Field label="Tags (comma-separated)" hint="e.g. esp32, antenna, soil-probe">
              <TextInput value={tags} onChange={(e) => setTags(e.target.value)} placeholder="optional" />
            </Field>
          </div>
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            accept=".md,.markdown,.txt,.csv,.json,.pdf,.png,.jpg,.jpeg,.webp"
            onChange={(e) => void upload(e.target.files)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => fileRef.current?.click()} disabled={!enabled || uploading}>
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              {uploading ? "Uploading…" : "Upload files"}
            </Button>
            <span className="text-[11px] text-slate-400">Markdown, text, CSV, JSON, PDF, images. Parsed + indexed on upload.</span>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      </SectionCard>

      <SectionCard title={`Artifact library (${artifacts.length})`} description="Generated Bloomii artifacts + uploaded documents in this project's knowledge lake.">
        {loading ? (
          <p className="text-sm text-slate-500">Loading artifacts…</p>
        ) : artifacts.length === 0 ? (
          <p className="text-sm text-slate-500">No artifacts yet. Upload documents or push generated artifacts to the lake.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-greenhouse-100 text-slate-500">
                  <th className="py-1.5 pr-3">Filename</th>
                  <th className="py-1.5 pr-3">Type</th>
                  <th className="py-1.5 pr-3">Rev</th>
                  <th className="py-1.5 pr-3">Parse</th>
                  <th className="py-1.5 pr-3">Index</th>
                  <th className="py-1.5 pr-3">Chunks</th>
                  <th className="py-1.5 pr-3">Tags</th>
                  <th className="py-1.5 pr-3"></th>
                </tr>
              </thead>
              <tbody>
                {artifacts.map((a) => (
                  <tr key={a.id} className="border-b border-greenhouse-50 align-top">
                    <td className="py-2 pr-3">
                      <span className="flex items-center gap-1.5 font-medium text-slate-700">
                        <FileText size={13} className="text-slate-400" />
                        {a.filename}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-slate-500">{ARTIFACT_TYPE_LABELS[a.artifactType]}</td>
                    <td className="py-2 pr-3 text-slate-400">{a.revisionId || "—"}</td>
                    <td className="py-2 pr-3"><Badge tone={PARSE_TONE[a.parseStatus]}>{a.parseStatus}</Badge></td>
                    <td className="py-2 pr-3"><Badge tone={INDEX_TONE[a.indexStatus]}>{a.indexStatus}</Badge></td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600">{a.chunkCount}</td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap gap-1">
                        {a.tags.map((t) => <Badge key={t} tone="violet">{t}</Badge>)}
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" onClick={() => void viewChunks(a)} disabled={busyId === a.id} title="View parsed chunks">
                          <Eye size={13} />
                        </Button>
                        <Button variant="ghost" onClick={() => void reindex(a.id)} disabled={!enabled || busyId === a.id} title="Reindex">
                          <RefreshCw size={13} className={busyId === a.id ? "animate-spin" : ""} />
                        </Button>
                        <Button variant="danger" onClick={() => void remove(a.id)} disabled={busyId === a.id} title="Delete">
                          <Trash2 size={13} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {chunksFor && (
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-greenhouse-800">
              Parsed chunks · {chunksFor.artifact.filename} ({chunksFor.chunks.length})
            </h3>
            <Button variant="ghost" onClick={() => setChunksFor(null)}><X size={14} /> Close</Button>
          </div>
          {chunksFor.chunks.length === 0 ? (
            <p className="text-sm text-slate-500">No chunks — the artifact may not be ingested yet.</p>
          ) : (
            <ul className="space-y-2">
              {chunksFor.chunks.map((c) => (
                <li key={c.id} className="rounded-lg border border-greenhouse-100 bg-greenhouse-50/40 p-3">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <Badge tone="slate">#{c.chunkIndex}</Badge>
                    {c.sectionTitle && <span>§ {c.sectionTitle}</span>}
                    {c.pageNumber != null && <span>p.{c.pageNumber}</span>}
                    <span>{c.tokenCount} tok</span>
                    <Badge tone={c.embeddingStatus === "embedded" ? "green" : c.embeddingStatus === "fallback" ? "amber" : "slate"}>{c.embeddingStatus}</Badge>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{c.text.slice(0, 500)}{c.text.length > 500 ? "…" : ""}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
