import { useMemo, useState } from "react";
import { Download, RotateCcw, TriangleAlert, Copy, Check } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  TELEMETRY_DISCLAIMER,
  exportBackendIngestionPseudocode,
  exportExamplePayloadJson,
  exportSchemaTs,
  exportTelemetryContractMarkdown,
  generateOpenApi,
  generateSqlMigration,
  validateTelemetryContract,
} from "@/lib/telemetry";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { Badge, Button, Card, PanelHeader, SeverityDot } from "@/components/ui";
import { TelemetryFieldTable } from "./TelemetryFieldTable";
import { TelemetryPayloadPreview } from "./TelemetryPayloadPreview";
import { AlertRulePreview } from "./AlertRulePreview";

type Tab = "fields" | "payload" | "schemas" | "storage" | "alerts";

function CodeView({ title, content, mime, filename, project }: { title: string; content: string; mime: string; filename: string; project: string }) {
  const [copied, setCopied] = useState(false);
  void project;
  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-greenhouse-100 px-3 py-2">
        <span className="text-sm font-semibold text-slate-700">{title}</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={async () => {
              if (await copyToClipboard(content)) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
            className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
          </button>
          <button onClick={() => downloadTextFile(filename, content, mime)} className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white hover:bg-greenhouse-700">
            <Download size={12} /> File
          </button>
        </div>
      </div>
      <pre className="max-h-[60vh] overflow-auto bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
        <code>{content}</code>
      </pre>
    </Card>
  );
}

export function TelemetryContractPage() {
  const project = useProjectStore((s) => s.project);
  const contract = useProjectStore((s) => s.telemetryContract);
  const reset = useProjectStore((s) => s.resetTelemetryContract);

  const [tab, setTab] = useState<Tab>("fields");
  const [status, setStatus] = useState("");

  const issues = useMemo(() => validateTelemetryContract(project, contract), [project, contract]);
  const criticalCount = issues.filter((i) => i.severity === "critical").length;
  const warnCount = issues.filter((i) => i.severity === "warning").length;

  const download = (kind: string) => {
    let content = "";
    let file = "";
    let mime = "text/plain";
    switch (kind) {
      case "md":
        content = exportTelemetryContractMarkdown(contract);
        file = makeFilename(project, "telemetry_contract", "md");
        mime = "text/markdown";
        break;
      case "schema":
        content = exportSchemaTs(contract);
        file = makeFilename(project, "telemetry_payload_v1_schema", "ts");
        mime = "text/typescript";
        break;
      case "openapi":
        content = generateOpenApi(contract);
        file = makeFilename(project, "telemetry_openapi", "yaml");
        mime = "text/yaml";
        break;
      case "sql":
        content = generateSqlMigration(contract);
        file = makeFilename(project, "telemetry_postgres", "sql");
        mime = "text/plain";
        break;
      case "json":
        content = exportExamplePayloadJson(contract);
        file = makeFilename(project, "example_payload", "json");
        mime = "application/json";
        break;
      case "pseudocode":
        content = exportBackendIngestionPseudocode(contract);
        file = makeFilename(project, "backend_ingestion_pseudocode", "md");
        mime = "text/markdown";
        break;
    }
    downloadTextFile(file, content, mime);
    setStatus(`Downloaded ${file}.`);
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "fields", label: "Fields" },
    { id: "payload", label: "Payload & API" },
    { id: "schemas", label: "Schemas" },
    { id: "storage", label: "Storage" },
    { id: "alerts", label: "Alerts & Freshness" },
  ];

  return (
    <div>
      <PanelHeader
        title="Telemetry Contract"
        description="Backend/device telemetry contract aligning firmware, backend, app, alerting, recommendations and storage. A draft for engineering alignment."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="slate">v{contract.version}</Badge>
            <Badge tone="red">{criticalCount} critical</Badge>
            <Badge tone="amber">{warnCount} warning</Badge>
            <Button onClick={reset} title="Restore default telemetry contract">
              <RotateCcw size={13} /> Reset
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <TriangleAlert size={15} className="mt-0.5 shrink-0" />
        <span>{TELEMETRY_DISCLAIMER}</span>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => download("md")} variant="primary">
          <Download size={13} /> Contract .md
        </Button>
        <Button onClick={() => download("schema")}>
          <Download size={13} /> schema.ts
        </Button>
        <Button onClick={() => download("openapi")}>
          <Download size={13} /> openapi.yaml
        </Button>
        <Button onClick={() => download("sql")}>
          <Download size={13} /> postgres.sql
        </Button>
        <Button onClick={() => download("json")}>
          <Download size={13} /> example.json
        </Button>
        <Button onClick={() => download("pseudocode")}>
          <Download size={13} /> ingestion.md
        </Button>
      </div>

      {status && <p className="mb-3 text-xs text-greenhouse-600">{status}</p>}

      {issues.length > 0 && (
        <div className="mb-4 rounded-xl border border-greenhouse-100 bg-white p-4 shadow-card">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Contract validation ({issues.length})</h3>
          <ul className="space-y-1.5">
            {issues.map((i) => (
              <li key={i.id} className="flex items-start gap-2 text-xs text-slate-600">
                <span className="mt-1">
                  <SeverityDot severity={i.severity === "critical" ? "critical" : i.severity === "warning" ? "warning" : "info"} />
                </span>
                <span>
                  <strong className="text-slate-700">{i.message}</strong> <span className="text-slate-400">{i.recommendation}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 flex gap-1 border-b border-greenhouse-100">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? "border-greenhouse-600 text-greenhouse-800" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "fields" && (
        <div>
          <TelemetryFieldTable title="Telemetry fields" fields={contract.telemetryFields.filter((f) => !f.future)} />
          <TelemetryFieldTable title="Status fields" fields={contract.statusFields} />
          <TelemetryFieldTable title="Optional / future fields" fields={contract.telemetryFields.filter((f) => f.future)} />
          <TelemetryFieldTable title="Backend-derived fields" fields={contract.derivedFields} />
        </div>
      )}
      {tab === "payload" && <TelemetryPayloadPreview contract={contract} />}
      {tab === "schemas" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <CodeView title="TypeScript + Zod (schema.ts)" content={exportSchemaTs(contract)} mime="text/typescript" filename={makeFilename(project, "telemetry_payload_v1_schema", "ts")} project={project.id} />
          <CodeView title="OpenAPI (yaml)" content={generateOpenApi(contract)} mime="text/yaml" filename={makeFilename(project, "telemetry_openapi", "yaml")} project={project.id} />
          <CodeView title="PostgreSQL migration" content={generateSqlMigration(contract)} mime="text/plain" filename={makeFilename(project, "telemetry_postgres", "sql")} project={project.id} />
          <CodeView title="Backend ingestion pseudocode" content={exportBackendIngestionPseudocode(contract)} mime="text/markdown" filename={makeFilename(project, "backend_ingestion_pseudocode", "md")} project={project.id} />
        </div>
      )}
      {tab === "storage" && (
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-700">Storage recommendation</h3>
          <div className="space-y-2">
            {contract.storageRecommendation.map((t) => (
              <div key={t.name} className="rounded-lg border border-greenhouse-100 p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono text-sm font-semibold text-slate-700">{t.name}</code>
                  <span className="text-xs text-slate-500">{t.purpose}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Keys: {t.keyFields.join(", ")}</div>
                <div className="text-[11px] text-slate-500">Indexes: {t.indexes.join(", ")}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            <strong>Supabase/Postgres:</strong> use these tables (see the SQL export). <strong>Firestore:</strong> use{" "}
            <code className="font-mono">devices/&#123;id&#125;/telemetry</code> subcollections + a single latest-status doc. Keep the pilot simple.
          </p>
        </Card>
      )}
      {tab === "alerts" && <AlertRulePreview contract={contract} />}
    </div>
  );
}
