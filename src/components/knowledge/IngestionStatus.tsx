import { Loader2, RefreshCw, Database, Cpu, FileScan } from "lucide-react";
import { Card, SectionCard, Button, Badge, type Tone } from "@/components/ui";
import type { KnowledgeIndexStatus } from "@/lib/knowledge";

function StatBox({ label, value, tone = "slate" }: { label: string; value: number | string; tone?: Tone }) {
  const toneClass: Record<Tone, string> = {
    slate: "text-slate-700",
    green: "text-greenhouse-700",
    amber: "text-amber-700",
    orange: "text-orange-700",
    red: "text-red-700",
    blue: "text-sky-700",
    violet: "text-violet-700",
  };
  return (
    <div className="rounded-lg border border-greenhouse-100 bg-white px-3 py-2">
      <p className={`text-lg font-bold tabular-nums ${toneClass[tone]}`}>{value}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}

/** Knowledge index health: configuration state, counts, reindex. */
export function IngestionStatus({
  status,
  loading,
  enabled,
  onReindex,
  onRefresh,
}: {
  status: KnowledgeIndexStatus | null;
  loading: boolean;
  enabled: boolean;
  onReindex: () => void;
  onRefresh: () => void;
}) {
  if (!status) {
    return (
      <Card className="p-4">
        <p className="text-sm text-slate-500">
          {enabled ? "Load index status to see ingestion health." : "Connect to the cloud to view the knowledge index."}
        </p>
        {enabled && (
          <Button variant="ghost" onClick={onRefresh} disabled={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Refresh
          </Button>
        )}
      </Card>
    );
  }

  return (
    <SectionCard
      title="Knowledge index"
      description={status.indexName}
      actions={
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </Button>
          <Button variant="primary" onClick={onReindex} disabled={!enabled || loading}>
            Reindex
          </Button>
        </div>
      }
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Badge tone={status.searchConfigured ? "green" : "slate"}>
          <Database size={12} /> AI Search {status.searchConfigured ? "live" : "local fallback"}
        </Badge>
        <Badge tone={status.embeddingConfigured ? "green" : "slate"}>
          <Cpu size={12} /> Embeddings {status.embeddingConfigured ? "live" : "fallback"}
        </Badge>
        <Badge tone={status.documentIntelligenceConfigured ? "green" : "slate"}>
          <FileScan size={12} /> Doc Intelligence {status.documentIntelligenceConfigured ? "live" : "text only"}
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <StatBox label="Artifacts" value={status.artifactCount} />
        <StatBox label="Indexed" value={status.indexedArtifactCount} tone="green" />
        <StatBox label="Chunks" value={status.chunkCount} tone="blue" />
        <StatBox label="Pending" value={status.pendingArtifacts} tone={status.pendingArtifacts > 0 ? "amber" : "slate"} />
        <StatBox label="Failed" value={status.failedArtifacts} tone={status.failedArtifacts > 0 ? "red" : "slate"} />
      </div>
    </SectionCard>
  );
}
