import { useCallback, useEffect, useMemo, useState } from "react";
import { Library, MessageSquareText, Activity, Download, CircleCheck } from "lucide-react";
import { PanelHeader, Badge, Button, Card } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { downloadTextFile } from "@/lib/export/exportTypes";
import { genId } from "@/data/ids";
import {
  KnowledgeClient,
  type AnswerStyle,
  type KnowledgeActionKind,
  type KnowledgeArtifact,
  type KnowledgeIndexStatus,
  type RagAnswer,
  type RagScope,
  DEFAULT_SEARCH_FILTERS,
} from "@/lib/knowledge";
import type { PcbConstraint } from "@/lib/pcb";
import { ArtifactLibrary } from "./ArtifactLibrary";
import { IngestionStatus } from "./IngestionStatus";
import { RagQueryPanel } from "./RagQueryPanel";
import { RetrievalResultsPanel } from "./RetrievalResultsPanel";

type Tab = "ask" | "library" | "index";

/**
 * Hardware Knowledge Lake — private, project-scoped RAG over Bloomii artifacts
 * and user-provided technical docs. Local-first: disabled until cloud is on.
 */
export function KnowledgeLakePage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);
  const testPlan = useProjectStore((s) => s.testPlan);
  const addRisk = useProjectStore((s) => s.addRisk);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const addTestCaseWith = useProjectStore((s) => s.addTestCaseWith);
  const addPcbConstraintItem = useProjectStore((s) => s.addPcbConstraintItem);
  const importExpertFeedback = useProjectStore((s) => s.importExpertFeedback);
  const patchProject = useProjectStore((s) => s.patchProject);

  const client = useMemo(() => new KnowledgeClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [tab, setTab] = useState<Tab>("ask");
  const [artifacts, setArtifacts] = useState<KnowledgeArtifact[]>([]);
  const [indexStatus, setIndexStatus] = useState<KnowledgeIndexStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [ragLoading, setRagLoading] = useState(false);
  const [answer, setAnswer] = useState<RagAnswer | null>(null);
  const [ragError, setRagError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const [arts, status] = await Promise.all([client.listArtifacts(project.id), client.indexStatus(project.id)]);
    if (arts.ok) setArtifacts(arts.value);
    if (status.ok) setIndexStatus(status.value);
    setLoading(false);
  }, [client, enabled, project.id]);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  const runQuery = useCallback(
    async (query: string, scope: RagScope, answerStyle: AnswerStyle) => {
      setRagLoading(true);
      setRagError(null);
      setAnswer(null);
      const res = await client.ragQuery({
        projectId: project.id,
        query,
        scope,
        topK: 8,
        filters: { ...DEFAULT_SEARCH_FILTERS },
        requireCitations: true,
        answerStyle,
        revisionId: project.revision,
      });
      if (res.ok) setAnswer(res.value);
      else setRagError(res.error.message);
      setRagLoading(false);
    },
    [client, project.id, project.revision],
  );

  const reindex = useCallback(async () => {
    setLoading(true);
    await client.reindex(project.id);
    await refresh();
  }, [client, project.id, refresh]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // ---- Create engineering records grounded in the RAG answer ----------------
  const createAction = useCallback(
    (kind: KnowledgeActionKind, ans: RagAnswer) => {
      const summary = ans.answer.split("\n").find((l) => l.trim().length > 0)?.slice(0, 160) ?? "From knowledge lake";
      const sourceLine = ans.citations.map((c) => c.filename + (c.pageNumber ? ` p.${c.pageNumber}` : "")).join("; ");
      const provenance = `Grounded in: ${sourceLine || "knowledge lake"}.`;

      switch (kind) {
        case "add_risk":
          addRisk({ title: summary, severity: "medium", affectedBlockIds: [], description: `${summary}\n${provenance}`, status: "open" });
          flash("Risk added from knowledge answer.");
          break;
        case "add_fmea":
          addFmeaItem({ failureMode: summary, effect: "See grounded knowledge answer.", notes: provenance });
          flash("FMEA item added from knowledge answer.");
          break;
        case "add_test_case": {
          const phaseId = testPlan.testPhases[0]?.id ?? "phase_module";
          addTestCaseWith(phaseId, { title: `Verify: ${summary}`, purpose: summary, notes: provenance });
          flash("Test case added from knowledge answer.");
          break;
        }
        case "add_expert_feedback":
          importExpertFeedback({ rawText: `${summary}\n\n${provenance}`, title: "Knowledge-lake finding", reviewerName: "Knowledge RAG" });
          flash("Expert feedback item created from knowledge answer.");
          break;
        case "add_component_note": {
          const note = `\n\n[Knowledge note] ${summary} ${provenance}`;
          patchProject({ notes: `${project.notes ?? ""}${note}`.trim() });
          flash("Component note appended to project notes.");
          break;
        }
        case "add_pcb_constraint": {
          const constraint: PcbConstraint = {
            id: genId("pcb"),
            title: summary,
            category: "manufacturability",
            priority: "should",
            severity: "warning",
            appliesToBlockIds: [],
            appliesToComponentIds: [],
            appliesToNets: [],
            description: summary,
            rationale: provenance,
            implementationGuidance: [],
            verificationMethod: [],
            status: "needs_expert_review",
            notes: provenance,
          };
          addPcbConstraintItem(constraint);
          flash("PCB constraint added (needs expert review).");
          break;
        }
      }
    },
    [addRisk, addFmeaItem, addTestCaseWith, addPcbConstraintItem, importExpertFeedback, patchProject, project.notes, testPlan.testPhases],
  );

  // ---- Exports --------------------------------------------------------------
  const exportManifest = () => {
    const manifest = {
      generatedAt: new Date().toISOString(),
      projectId: project.id,
      projectName: project.projectName,
      revision: project.revision,
      index: indexStatus,
      artifacts: artifacts.map((a) => ({
        id: a.id,
        filename: a.filename,
        artifactType: a.artifactType,
        source: a.source,
        revisionId: a.revisionId,
        parseStatus: a.parseStatus,
        indexStatus: a.indexStatus,
        chunkCount: a.chunkCount,
        hash: a.hash,
        tags: a.tags,
      })),
      disclaimer: "Hardware knowledge index manifest — review sketches only, not manufacturing-ready.",
    };
    downloadTextFile("knowledge_index_manifest.json", JSON.stringify(manifest, null, 2), "application/json");
  };

  const exportRagAnswer = () => {
    if (!answer) return;
    const date = new Date().toISOString().slice(0, 10);
    const cites = answer.citations
      .map((c, i) => `${i + 1}. ${c.filename}${c.sectionTitle ? ` § ${c.sectionTitle}` : ""}${c.pageNumber ? ` p.${c.pageNumber}` : ""} (${c.artifactType})`)
      .join("\n");
    const md = [
      `# Knowledge RAG answer — ${date}`,
      "",
      `**Project:** ${project.projectName} (rev ${project.revision})`,
      `**Scope:** ${answer.scope} · **Confidence:** ${answer.confidence}${answer.usedFallback ? " · offline synthesis" : ""}`,
      "",
      "## Answer",
      "",
      answer.answer,
      "",
      "## Citations",
      "",
      cites || "_No citations — unverified._",
      "",
      "## Limitations",
      "",
      answer.limitations.map((l) => `- ${l}`).join("\n"),
      "",
      "## Suggested next actions",
      "",
      answer.suggestedNextActions.map((a) => `- ${a}`).join("\n"),
      "",
      "_Architecture-sketch knowledge answer — not verified specs, safety or compliance._",
    ].join("\n");
    downloadTextFile(`rag_answer_${date}.md`, md, "text/markdown");
  };

  const exportIngestionReport = () => {
    const lines = [
      `# Artifact ingestion report — ${project.projectName}`,
      "",
      `Revision ${project.revision} · generated ${new Date().toISOString()}`,
      "",
      indexStatus
        ? `Index: ${indexStatus.indexName} · ${indexStatus.artifactCount} artifacts · ${indexStatus.chunkCount} chunks · ${indexStatus.failedArtifacts} failed`
        : "Index status unavailable.",
      "",
      "| Filename | Type | Parse | Index | Chunks | Tags |",
      "|---|---|---|---|---|---|",
      ...artifacts.map((a) => `| ${a.filename} | ${a.artifactType} | ${a.parseStatus} | ${a.indexStatus} | ${a.chunkCount} | ${a.tags.join(" ")} |`),
    ];
    downloadTextFile("artifact_ingestion_report.md", lines.join("\n"), "text/markdown");
  };

  const exportCitationReport = () => {
    if (!answer) return;
    const lines = [
      `# Source citation report`,
      "",
      `Query scope ${answer.scope} · ${answer.citations.length} citations · confidence ${answer.confidence}`,
      "",
      ...answer.retrievedChunks.map(
        (c, i) => `## [${i + 1}] ${c.filename} (${c.artifactType})\n\n- Section: ${c.sectionTitle ?? "—"}\n- Page: ${c.pageNumber ?? "—"}\n- Revision: ${c.revisionId || "—"}\n- Score: ${c.score.toFixed(3)}\n\n> ${c.text.slice(0, 500).replace(/\n/g, " ")}`,
      ),
    ];
    downloadTextFile("source_citation_report.md", lines.join("\n"), "text/markdown");
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Hardware Knowledge Lake"
        description="Private, project-scoped retrieval over Bloomii artifacts and your uploaded technical docs. Grounded, cited answers for hardware engineering only."
        actions={<Badge tone={enabled ? "green" : "slate"}>{enabled ? "Cloud on" : "Local-first (offline)"}</Badge>}
      />

      {!enabled && (
        <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          The knowledge lake needs the Azure cloud backbone. Enable cloud and set a backend URL in the <strong>Cloud</strong> settings page.
        </Card>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800">
          <CircleCheck size={15} /> {toast}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {([["ask", "Ask (RAG)", MessageSquareText], ["library", "Artifact Library", Library], ["index", "Index Status", Activity]] as const).map(([t, label, Icon]) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === t ? "border-greenhouse-300 bg-greenhouse-50 text-greenhouse-800" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {tab === "ask" && (
        <div className="space-y-4">
          <RagQueryPanel enabled={enabled} loading={ragLoading} onSubmit={runQuery} />
          {ragError && <Card className="border-red-200 bg-red-50 p-3 text-sm text-red-700">{ragError}</Card>}
          {answer && (
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={exportRagAnswer}><Download size={14} /> Export answer (.md)</Button>
              <Button variant="ghost" onClick={exportCitationReport}><Download size={14} /> Export citations (.md)</Button>
            </div>
          )}
          <RetrievalResultsPanel answer={answer} onCreateAction={createAction} />
        </div>
      )}

      {tab === "library" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={exportManifest}><Download size={14} /> Index manifest (.json)</Button>
            <Button variant="ghost" onClick={exportIngestionReport}><Download size={14} /> Ingestion report (.md)</Button>
          </div>
          <ArtifactLibrary
            client={client}
            enabled={enabled}
            projectId={project.id}
            revision={project.revision}
            artifacts={artifacts}
            loading={loading}
            onChanged={refresh}
          />
        </div>
      )}

      {tab === "index" && (
        <IngestionStatus status={indexStatus} loading={loading} enabled={enabled} onReindex={reindex} onRefresh={refresh} />
      )}
    </div>
  );
}
