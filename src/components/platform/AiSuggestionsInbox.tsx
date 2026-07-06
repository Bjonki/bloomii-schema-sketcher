import { useCallback, useEffect, useState } from "react";
import { Inbox, Check, X, Pencil, ArrowRightLeft, Sparkles, Save } from "lucide-react";
import { Card, Badge, Button, Select, TextArea } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { genId } from "@/data/ids";
import type { CloudClient } from "@/lib/cloud";
import type { PcbConstraint } from "@/lib/pcb";
import {
  SUGGESTION_SOURCE_LABELS,
  SUGGESTION_TARGET_LABELS,
  SUGGESTION_TARGET_OPTIONS,
  type AiSuggestion,
  type AiSuggestionStatus,
  type AiSuggestionTarget,
} from "@/lib/platform";

const STATUS_FILTERS: { value: AiSuggestionStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "edited", label: "Edited" },
  { value: "approved", label: "Approved" },
  { value: "converted", label: "Converted" },
  { value: "rejected", label: "Rejected" },
];

/**
 * Unified AI suggestions inbox.
 *
 * Collects proposals from every AI source (datasheet extraction, expert-feedback
 * classifier, FMEA enricher, test-gap analyzer, agent runs, cloud Copilot) plus
 * local deterministic analysis. Humans stay in control: approve / reject / edit,
 * then convert into a real engineering artifact. AI proposes; humans approve.
 */
export function AiSuggestionsInbox({
  seedSuggestions,
  cloudEnabled,
  client,
}: {
  seedSuggestions: AiSuggestion[];
  cloudEnabled: boolean;
  client: CloudClient;
}) {
  const project = useProjectStore((s) => s.project);
  const testPlan = useProjectStore((s) => s.testPlan);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);
  const addRisk = useProjectStore((s) => s.addRisk);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const addTestCaseWith = useProjectStore((s) => s.addTestCaseWith);
  const addPcbConstraintItem = useProjectStore((s) => s.addPcbConstraintItem);
  const patchProject = useProjectStore((s) => s.patchProject);
  const addChangeRequest = useProjectStore((s) => s.addChangeRequest);
  const importExpertFeedback = useProjectStore((s) => s.importExpertFeedback);

  const [list, setList] = useState<AiSuggestion[]>(seedSuggestions);
  const [filter, setFilter] = useState<AiSuggestionStatus | "all">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [targetById, setTargetById] = useState<Record<string, AiSuggestionTarget>>({});
  const [toast, setToast] = useState("");
  const [pulling, setPulling] = useState(false);

  // Re-seed if the incoming local suggestions change (keeps any pulled/edited ones).
  const seedKey = seedSuggestions.map((s) => s.id).join(",");
  useEffect(() => {
    setList((prev) => {
      const pulled = prev.filter((p) => p.source !== "local_analyzer");
      return [...seedSuggestions, ...pulled];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3500);
  };

  const setStatus = (id: string, status: AiSuggestionStatus) =>
    setList((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));

  const targetFor = (s: AiSuggestion): AiSuggestionTarget => targetById[s.id] ?? s.suggestedTarget;

  const convert = useCallback(
    (s: AiSuggestion) => {
      const target = targetFor(s);
      switch (target) {
        case "risk":
          addRisk({ title: s.title, severity: "medium", affectedBlockIds: [], description: s.body, status: "open" });
          break;
        case "fmea_item":
          addFmeaItem({ failureMode: s.title, effect: s.body });
          break;
        case "test_case": {
          const phaseId = testPlan.testPhases[0]?.id ?? "phase_module";
          addTestCaseWith(phaseId, { title: s.title });
          break;
        }
        case "pcb_constraint": {
          const constraint: PcbConstraint = {
            id: genId("pcb"),
            title: s.title,
            category: "manufacturability",
            priority: "should",
            severity: "warning",
            appliesToBlockIds: [],
            appliesToComponentIds: [],
            appliesToNets: [],
            description: s.body,
            rationale: "Proposed from an AI suggestion — needs expert review.",
            implementationGuidance: [],
            verificationMethod: [],
            status: "needs_expert_review",
            notes: `Source: ${SUGGESTION_SOURCE_LABELS[s.source]}`,
          };
          addPcbConstraintItem(constraint);
          break;
        }
        case "component_note": {
          const note = `[AI note] ${s.title}: ${s.body}`;
          patchProject({ notes: `${project.notes ?? ""}\n\n${note}`.trim() });
          break;
        }
        case "revision_change":
          addChangeRequest(currentRevisionId, { title: s.title, description: s.body });
          break;
        case "expert_feedback":
          importExpertFeedback({ rawText: s.body, title: s.title, summary: s.body });
          break;
      }
      setStatus(s.id, "converted");
      flash(`Converted to ${SUGGESTION_TARGET_LABELS[target]} (proposal — needs expert review).`);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [targetById, testPlan, currentRevisionId, project.notes],
  );

  const startEdit = (s: AiSuggestion) => {
    setEditingId(s.id);
    setDraft(s.body);
  };
  const saveEdit = (id: string) => {
    setList((prev) => prev.map((s) => (s.id === id ? { ...s, body: draft, status: "edited" } : s)));
    setEditingId(null);
    flash("Suggestion edited.");
  };

  const pullCloud = useCallback(async () => {
    if (!cloudEnabled) return;
    setPulling(true);
    const res = await client.runAgent({
      projectId: project.id,
      revisionId: null,
      query: "Review the current hardware design and propose concrete engineering improvements.",
      contextScope: "project",
      artifactIds: [],
      agentType: "design_review",
      options: {},
    });
    if (res.ok) {
      const now = new Date().toISOString();
      const pulled: AiSuggestion[] = res.value.findings.slice(0, 8).map((f, i) => ({
        id: `cloud_${Date.now()}_${i}`,
        source: "agent_run",
        title: f.length > 80 ? `${f.slice(0, 77)}…` : f,
        body: f,
        suggestedTarget: "expert_feedback",
        confidence: null,
        status: "new",
        originLabel: `Agent · ${res.value.agentType}`,
        createdAt: now,
      }));
      setList((prev) => [...pulled, ...prev]);
      flash(`Pulled ${pulled.length} agent suggestion(s).`);
    } else {
      flash(res.error.message);
    }
    setPulling(false);
  }, [cloudEnabled, client, project.id]);

  const shown = filter === "all" ? list : list.filter((s) => s.status === filter);

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <Inbox size={15} className="text-greenhouse-600" /> AI suggestions inbox
        </h3>
        <div className="flex items-center gap-2">
          <Select value={filter} onChange={(v) => setFilter(v as AiSuggestionStatus | "all")} options={STATUS_FILTERS} className="w-36" />
          <Button variant="primary" onClick={pullCloud} disabled={!cloudEnabled || pulling}>
            <Sparkles size={13} /> {pulling ? "Pulling…" : "Pull cloud suggestions"}
          </Button>
        </div>
      </div>

      <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
        AI proposes; you approve. Converting a suggestion creates a proposal that still requires expert review — it is never applied silently.
      </p>

      {shown.length === 0 ? (
        <p className="text-xs text-slate-500">No suggestions for this filter.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((s) => (
            <li key={s.id} className="rounded-lg border border-greenhouse-100 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-slate-700">{s.title}</span>
                <Badge tone="violet">{SUGGESTION_SOURCE_LABELS[s.source]}</Badge>
                {s.confidence != null && <Badge tone="slate">{Math.round(s.confidence * 100)}% conf.</Badge>}
                <Badge tone={s.status === "converted" ? "green" : s.status === "rejected" ? "red" : s.status === "approved" ? "blue" : "amber"}>{s.status}</Badge>
              </div>
              {editingId === s.id ? (
                <div className="mt-2">
                  <TextArea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <div className="mt-1 flex gap-2">
                    <Button variant="primary" onClick={() => saveEdit(s.id)}>
                      <Save size={13} /> Save
                    </Button>
                    <Button onClick={() => setEditingId(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-600">{s.body}</p>
              )}
              <div className="mt-0.5 text-[11px] text-slate-400">{s.originLabel}</div>

              {s.status !== "converted" && s.status !== "rejected" && editingId !== s.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button onClick={() => setStatus(s.id, "approved")} title="Mark reviewed">
                    <Check size={13} /> Approve
                  </Button>
                  <Button variant="danger" onClick={() => setStatus(s.id, "rejected")}>
                    <X size={13} /> Reject
                  </Button>
                  <Button onClick={() => startEdit(s)}>
                    <Pencil size={13} /> Edit
                  </Button>
                  <span className="ml-1 text-[11px] text-slate-400">Convert to:</span>
                  <Select
                    value={targetFor(s)}
                    onChange={(v) => setTargetById((prev) => ({ ...prev, [s.id]: v as AiSuggestionTarget }))}
                    options={SUGGESTION_TARGET_OPTIONS}
                    className="w-40"
                  />
                  <Button variant="primary" onClick={() => convert(s)}>
                    <ArrowRightLeft size={13} /> Convert
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {toast && <p className="mt-2 text-xs text-greenhouse-700">{toast}</p>}
    </Card>
  );
}
