import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageSquareText, Upload, Download, RefreshCw, Loader2, CircleCheck, Sparkles, FileStack } from "lucide-react";
import { PanelHeader, Card, SectionCard, Field, Select, TextInput, TextArea, Badge, Button, type Tone } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { downloadTextFile } from "@/lib/export/exportTypes";
import { genId } from "@/data/ids";
import {
  FeedbackDocClient,
  DOCUMENT_TYPE_OPTIONS,
  REVIEWER_ROLE_OPTIONS,
  DOCUMENT_TYPE_LABELS,
  type ClassificationStatus,
  type DocumentType,
  type FeedbackActionProposal,
  type FeedbackClassificationOutput,
  type FeedbackDocument,
  type ParsedFeedbackSegment,
  type ParseStatus,
  type ReviewerRole,
} from "@/lib/feedbackDocs";
import type { PcbConstraint } from "@/lib/pcb";
import type { ReviewerRole as ExpertReviewerRole } from "@/lib/expertReview";
import { ParsedFeedbackReview } from "./ParsedFeedbackReview";
import { FeedbackLinkingPanel } from "./FeedbackLinkingPanel";
import { FeedbackActionProposalReview } from "./FeedbackActionProposalReview";

const PARSE_TONE: Record<ParseStatus, Tone> = { not_parsed: "slate", parsing: "blue", parsed: "green", failed: "red" };
const CLASS_TONE: Record<ClassificationStatus, Tone> = { not_classified: "slate", classifying: "blue", classified: "green", failed: "red" };

/**
 * Expert Feedback + Document Intelligence Pipeline. Upload/paste expert
 * feedback, classify + link + propose actions, then import approved items into
 * the Expert Review, Revisions, FMEA, Test Plan and PCB modules. Local-first.
 */
export function FeedbackDocumentImportPage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const testPlan = useProjectStore((s) => s.testPlan);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const traceabilityRequirements = useProjectStore((s) => s.traceabilityRequirements);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);

  const importExpertFeedback = useProjectStore((s) => s.importExpertFeedback);
  const addChangeRequest = useProjectStore((s) => s.addChangeRequest);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const addTestCaseWith = useProjectStore((s) => s.addTestCaseWith);
  const addPcbConstraintItem = useProjectStore((s) => s.addPcbConstraintItem);
  const patchProject = useProjectStore((s) => s.patchProject);

  const client = useMemo(() => new FeedbackDocClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const fileRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<FeedbackDocument[]>([]);
  const [selected, setSelected] = useState<FeedbackDocument | null>(null);
  const [segments, setSegments] = useState<ParsedFeedbackSegment[]>([]);
  const [output, setOutput] = useState<FeedbackClassificationOutput | null>(null);
  const [proposals, setProposals] = useState<FeedbackActionProposal[]>([]);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [combinedText, setCombinedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Import form state.
  const [pasteText, setPasteText] = useState("");
  const [docType, setDocType] = useState<DocumentType>("expert_review_pdf");
  const [reviewerName, setReviewerName] = useState("");
  const [reviewerRole, setReviewerRole] = useState<ReviewerRole>("pcb_designer");

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };

  const projectContext = useMemo(
    () => ({
      blocks: project.blocks.map((b) => ({ id: b.id, name: b.name })),
      nets: project.nets.map((n) => ({ id: n.id, name: n.name })),
      components: project.bom.map((c) => ({ id: c.id, name: c.reference || c.candidatePart })),
      requirements: traceabilityRequirements.map((r) => ({ id: r.id, code: r.requirementCode })),
      pcbConstraints: pcbConstraints.map((c) => ({ id: c.id, title: c.title })),
      tests: testPlan.testCases.map((t) => ({ id: t.id, title: t.title })),
      fmea: fmeaItems.map((f) => ({ id: f.id, code: f.fmeaCode })),
    }),
    [project.blocks, project.nets, project.bom, traceabilityRequirements, pcbConstraints, testPlan.testCases, fmeaItems],
  );

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const res = await client.list(project.id);
    if (res.ok) setDocs(res.value);
  }, [client, enabled, project.id]);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  const classifyDoc = useCallback(
    async (doc: FeedbackDocument) => {
      setSelected(doc);
      setLoading(true);
      setProposals([]);
      setAppliedIds([]);
      const res = await client.classify(doc.id, { projectContext });
      if (res.ok) {
        setOutput(res.value);
        setSegments(res.value.feedbackItems);
      }
      setLoading(false);
      void refresh();
    },
    [client, projectContext, refresh],
  );

  const uploadFile = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0 || !enabled) return;
      setLoading(true);
      const res = await client.uploadDocument(files[0], {
        projectId: project.id,
        filename: files[0].name,
        revisionId: project.revision,
        documentType: docType,
        reviewerName,
        reviewerRole,
      });
      setLoading(false);
      if (fileRef.current) fileRef.current.value = "";
      if (res.ok) {
        await refresh();
        await classifyDoc(res.value);
      }
    },
    [client, enabled, project.id, project.revision, docType, reviewerName, reviewerRole, refresh, classifyDoc],
  );

  const pasteFeedback = useCallback(async () => {
    if (!pasteText.trim() || !enabled) return;
    setLoading(true);
    const res = await client.paste({
      projectId: project.id,
      revisionId: project.revision,
      text: pasteText.trim(),
      documentType: docType,
      reviewerName,
      reviewerRole,
    });
    setLoading(false);
    if (res.ok) {
      setPasteText("");
      await refresh();
      await classifyDoc(res.value);
    }
  }, [client, enabled, pasteText, project.id, project.revision, docType, reviewerName, reviewerRole, refresh, classifyDoc]);

  const editSegment = useCallback((segId: string, patch: Partial<ParsedFeedbackSegment["proposedFeedbackItem"]>) => {
    setSegments((prev) => prev.map((s) => (s.id === segId ? { ...s, proposedFeedbackItem: { ...s.proposedFeedbackItem, ...patch }, detectedSeverity: patch.severity ?? s.detectedSeverity, detectedCategory: patch.category ?? s.detectedCategory } : s)));
  }, []);

  const toggleApprove = useCallback((segId: string, approved: boolean) => {
    setSegments((prev) => prev.map((s) => (s.id === segId ? { ...s, approved } : s)));
  }, []);

  const applyApproved = useCallback(async () => {
    if (!selected) return;
    const approvedIds = segments.filter((s) => s.approved).map((s) => s.id);
    if (approvedIds.length === 0) {
      flash("Approve at least one segment first.");
      return;
    }
    setLoading(true);
    const res = await client.apply(selected.id, { segmentIds: approvedIds, actionIds: [] });
    setLoading(false);
    if (res.ok) {
      setProposals(res.value.proposals);
      setCombinedText(res.value.combinedFeedbackText);
      flash(`${approvedIds.length} segment(s) approved. Review the proposed actions below.`);
    }
  }, [client, selected, segments]);

  const createReviewSession = useCallback(() => {
    if (!combinedText.trim()) {
      flash("Apply approved segments first to build the session text.");
      return;
    }
    importExpertFeedback({
      rawText: combinedText,
      title: `Imported: ${selected?.filename ?? "expert feedback"}`,
      reviewerName: reviewerName || "Imported reviewer",
      reviewerRole: reviewerRole as ExpertReviewerRole,
    });
    flash("Expert review session created from approved feedback.");
  }, [combinedText, importExpertFeedback, reviewerName, reviewerRole, selected]);

  const confirmProposal = useCallback(
    (p: FeedbackActionProposal) => {
      const payload = p.payload;
      const str = (k: string, fb = "") => (typeof payload[k] === "string" ? (payload[k] as string) : fb);
      const cites = p.sourceCitations.map((c) => c.location || (c.page != null ? `p.${c.page}` : "src")).join(", ");
      const provenance = `From imported feedback (${cites || "cited"}).`;

      switch (p.actionType) {
        case "create_change_request":
          addChangeRequest(currentRevisionId, { title: str("title", p.title), description: `${str("description", p.description)}\n${provenance}` });
          break;
        case "create_fmea_item":
          addFmeaItem({ failureMode: str("failureMode", p.title), effect: str("effect", p.description), notes: provenance });
          break;
        case "create_test_case": {
          const phaseId = testPlan.testPhases[0]?.id ?? "phase_module";
          addTestCaseWith(phaseId, { title: str("title", p.title), purpose: str("purpose", p.description), notes: provenance });
          break;
        }
        case "create_pcb_constraint": {
          const constraint: PcbConstraint = {
            id: genId("pcb"),
            title: str("title", p.title),
            category: "manufacturability",
            priority: "should",
            severity: "warning",
            appliesToBlockIds: [],
            appliesToComponentIds: [],
            appliesToNets: [],
            description: str("description", p.description),
            rationale: provenance,
            implementationGuidance: [],
            verificationMethod: [],
            status: "needs_expert_review",
            notes: provenance,
          };
          addPcbConstraintItem(constraint);
          break;
        }
        case "create_component_warning":
          patchProject({ notes: `${project.notes ?? ""}\n\n[Feedback · component] ${str("note", p.description)} ${provenance}`.trim() });
          break;
        case "create_compliance_note":
          patchProject({ notes: `${project.notes ?? ""}\n\n[Feedback · compliance] ${str("note", p.description)} ${provenance}`.trim() });
          break;
        case "create_expert_feedback_item":
        case "create_expert_action":
        case "no_action":
          break;
      }
      setAppliedIds((ids) => [...ids, p.id]);
      flash(`Applied: ${p.title}`);
    },
    [addChangeRequest, addFmeaItem, addTestCaseWith, addPcbConstraintItem, patchProject, currentRevisionId, project.notes, testPlan.testPhases],
  );

  // ---- Exports --------------------------------------------------------------
  const exportParsedReport = () => {
    if (!output) return;
    const lines = [
      `# Parsed feedback report — ${selected?.filename ?? "feedback"}`,
      "",
      output.summary,
      "",
      ...output.feedbackItems.map((s) => `- [${s.detectedSeverity}] (${s.detectedCategory}) ${s.text}${s.sourceLocation ? ` — ${s.sourceLocation}` : ""}`),
      "",
      "_Deterministic classification — verify before importing. Not legal/compliance advice._",
    ];
    downloadTextFile("parsed_feedback_report.md", lines.join("\n"), "text/markdown");
  };

  const exportImportSummary = () => {
    if (!output) return;
    const lines = [
      `# Expert feedback import summary — ${project.projectName}`,
      "",
      `Reviewer: ${reviewerName || "—"} (${reviewerRole})`,
      `Document: ${selected?.filename ?? "—"} (${selected ? DOCUMENT_TYPE_LABELS[selected.documentType] : "—"})`,
      "",
      `## Critical (${output.criticalIssues.length})`,
      ...output.criticalIssues.map((c) => `- ${c}`),
      `## Major (${output.majorIssues.length})`,
      ...output.majorIssues.map((c) => `- ${c}`),
      `## Suggestions (${output.suggestions.length})`,
      ...output.suggestions.map((c) => `- ${c}`),
      `## Open questions (${output.openQuestions.length})`,
      ...output.openQuestions.map((c) => `- ${c}`),
    ];
    downloadTextFile("expert_feedback_import_summary.md", lines.join("\n"), "text/markdown");
  };

  const exportActionRegister = () => {
    const rows = ["action_type,target_module,title,confidence,description"];
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    for (const p of proposals) rows.push([p.actionType, p.targetModule, esc(p.title), p.confidence, esc(p.description)].join(","));
    downloadTextFile("proposed_action_register.csv", rows.join("\n"), "text/csv");
  };

  const exportCitationMap = () => {
    if (!output) return;
    const lines = [`# Source citation map — ${selected?.filename ?? "feedback"}`, ""];
    for (const s of output.feedbackItems) {
      lines.push(`- **${s.proposedFeedbackItem.title}** (${s.sourceLocation || (s.pageNumber != null ? `p.${s.pageNumber}` : "?")}): “${s.text}”`);
    }
    downloadTextFile("source_citation_map.md", lines.join("\n"), "text/markdown");
  };

  const approvedCount = segments.filter((s) => s.approved).length;

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Expert Feedback Import"
        description="Upload or paste expert-review PDFs, emails, transcripts and notes. Classify, link, and import approved items into Expert Review, Revisions, FMEA, Test Plan and PCB. Hardware-only; nothing changes without approval."
        actions={<Badge tone={enabled ? "green" : "slate"}><MessageSquareText size={13} /> {enabled ? "Cloud on" : "Local-first (offline)"}</Badge>}
      />

      {!enabled && (
        <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          This pipeline needs the Azure cloud backbone. Enable cloud and set a backend URL in the <strong>Cloud</strong> settings page.
        </Card>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800">
          <CircleCheck size={15} /> {toast}
        </div>
      )}

      <SectionCard title="Import feedback" description="Upload a document or paste text. Assign the reviewer and document type.">
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Document type"><Select value={docType} onChange={(v) => setDocType(v as DocumentType)} options={DOCUMENT_TYPE_OPTIONS} /></Field>
            <Field label="Reviewer name"><TextInput value={reviewerName} onChange={(e) => setReviewerName(e.target.value)} placeholder="e.g. Jane Doe" /></Field>
            <Field label="Reviewer role"><Select value={reviewerRole} onChange={(v) => setReviewerRole(v as ReviewerRole)} options={REVIEWER_ROLE_OPTIONS} /></Field>
          </div>
          <input ref={fileRef} type="file" className="hidden" accept=".pdf,.png,.jpg,.jpeg,.webp,.md,.markdown,.txt" onChange={(e) => void uploadFile(e.target.files)} />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={() => fileRef.current?.click()} disabled={!enabled || loading}><Upload size={14} /> Upload document</Button>
            <span className="text-[11px] text-slate-400">PDF, image, Markdown, text.</span>
          </div>
          <Field label="…or paste feedback">
            <TextArea rows={4} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder="Paste expert review comments, email, or transcript…" />
          </Field>
          <Button variant="primary" onClick={pasteFeedback} disabled={!enabled || loading || pasteText.trim().length === 0}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Parse & classify
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title={`Feedback documents (${docs.length})`}
        actions={<Button variant="ghost" onClick={refresh} disabled={!enabled || loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</Button>}
      >
        {docs.length === 0 ? (
          <p className="text-sm text-slate-500">No feedback documents yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-greenhouse-100 text-slate-500">
                  <th className="py-1.5 pr-3">Filename</th><th className="py-1.5 pr-3">Type</th><th className="py-1.5 pr-3">Reviewer</th>
                  <th className="py-1.5 pr-3">Parse</th><th className="py-1.5 pr-3">Classify</th><th className="py-1.5 pr-3">Segments</th><th className="py-1.5 pr-3"></th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id} className={`border-b border-greenhouse-50 ${selected?.id === d.id ? "bg-greenhouse-50/50" : ""}`}>
                    <td className="py-2 pr-3 font-medium text-slate-700"><span className="flex items-center gap-1.5"><FileStack size={13} className="text-slate-400" />{d.filename}</span></td>
                    <td className="py-2 pr-3 text-slate-500">{DOCUMENT_TYPE_LABELS[d.documentType]}</td>
                    <td className="py-2 pr-3 text-slate-500">{d.reviewerName || "—"}</td>
                    <td className="py-2 pr-3"><Badge tone={PARSE_TONE[d.parseStatus]}>{d.parseStatus}</Badge></td>
                    <td className="py-2 pr-3"><Badge tone={CLASS_TONE[d.classificationStatus]}>{d.classificationStatus}</Badge></td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600">{d.segmentCount}</td>
                    <td className="py-2 pr-3"><Button variant="ghost" onClick={() => void classifyDoc(d)}>Open</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {output && (
        <>
          <SectionCard
            title="Classification summary"
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="ghost" onClick={exportParsedReport}><Download size={14} /> Report</Button>
                <Button variant="ghost" onClick={exportImportSummary}><Download size={14} /> Summary</Button>
                <Button variant="ghost" onClick={exportActionRegister} disabled={proposals.length === 0}><Download size={14} /> Actions CSV</Button>
                <Button variant="ghost" onClick={exportCitationMap}><Download size={14} /> Citations</Button>
              </div>
            }
          >
            <p className="text-sm text-slate-600">{output.summary}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="red">{output.criticalIssues.length} critical</Badge>
              <Badge tone="orange">{output.majorIssues.length} major</Badge>
              <Badge tone="blue">{output.suggestions.length} suggestions</Badge>
              <Badge tone="slate">{output.openQuestions.length} questions</Badge>
              {!output.usedLiveModel && <Badge tone="slate">offline classification</Badge>}
            </div>
          </SectionCard>

          <FeedbackLinkingPanel output={output} />

          <ParsedFeedbackReview segments={segments} onEdit={editSegment} onToggleApprove={toggleApprove} />

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={applyApproved} disabled={!enabled || loading || approvedCount === 0}>Apply {approvedCount} approved</Button>
            <Button variant="ghost" onClick={createReviewSession} disabled={!combinedText.trim()}>Create expert review session</Button>
          </div>

          <FeedbackActionProposalReview proposals={proposals} appliedIds={appliedIds} onConfirm={confirmProposal} />
        </>
      )}
    </div>
  );
}
