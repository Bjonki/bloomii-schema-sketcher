import { useMemo, useState } from "react";
import {
  Cpu,
  AlertTriangle,
  Footprints,
  ShieldAlert,
  FlaskConical,
  HelpCircle,
  RotateCcw,
  Copy,
  Check,
  Plus,
} from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  entryById,
  evaluateComponentReadiness,
  generateComponentReviewQuestions,
  summarizeComponentMapping,
  type ComponentMapping,
} from "@/lib/components";
import { copyToClipboard } from "@/lib/export";
import { Badge, Button, Card, PanelHeader } from "@/components/ui";
import { ComponentCard } from "./ComponentCard";
import { ComponentMapper } from "./ComponentMapper";

type FilterKey = "unmapped" | "exact_required" | "high_risk" | "selected" | "rejected" | "prototype_only" | "commercial_candidate";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "unmapped", label: "Unmapped" },
  { key: "exact_required", label: "Exact part required" },
  { key: "high_risk", label: "High risk" },
  { key: "selected", label: "Selected" },
  { key: "rejected", label: "Rejected" },
  { key: "prototype_only", label: "Prototype only" },
  { key: "commercial_candidate", label: "Commercial candidate" },
];

function SummaryCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-none text-slate-800">{value}</div>
          <div className="mt-0.5 text-[11px] leading-tight text-slate-500">{label}</div>
        </div>
      </div>
    </Card>
  );
}

export function ComponentMappingPage() {
  const project = useProjectStore((s) => s.project);
  const library = useProjectStore((s) => s.componentLibrary);
  const mappings = useProjectStore((s) => s.componentMappings);
  const resetComponentMapping = useProjectStore((s) => s.resetComponentMapping);
  const patchProject = useProjectStore((s) => s.patchProject);

  const [openBlockId, setOpenBlockId] = useState<string | null>(null);
  const [active, setActive] = useState<Set<FilterKey>>(new Set());
  const [showQuestions, setShowQuestions] = useState(false);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");

  const blockName = useMemo(() => {
    const map = new Map(project.blocks.map((b) => [b.id, b.name]));
    return (id: string) => map.get(id) ?? id;
  }, [project.blocks]);

  const summary = useMemo(() => summarizeComponentMapping(project, library, mappings), [project, library, mappings]);
  const issues = useMemo(() => evaluateComponentReadiness(project, library, mappings), [project, library, mappings]);
  const questions = useMemo(() => generateComponentReviewQuestions(project, library, mappings), [project, library, mappings]);

  const present = useMemo(
    () => mappings.filter((m) => project.blocks.some((b) => b.id === m.blockId && b.status !== "excluded")),
    [mappings, project.blocks],
  );

  const matches = (m: ComponentMapping): boolean => {
    if (active.size === 0) return true;
    const entry = entryById(library, m.selectedEntryId);
    const hasSelection = !!m.selectedEntryId || !!m.manualOverride?.trim();
    const exactRequired = m.candidateEntryIds.some((id) => entryById(library, id)?.exactPartRequiredBeforePcb);
    for (const key of active) {
      if (key === "unmapped" && hasSelection) return false;
      if (key === "exact_required" && !exactRequired) return false;
      if (key === "high_risk" && !(entry && (entry.riskLevel === "high" || entry.riskLevel === "critical"))) return false;
      if (key === "selected" && !hasSelection) return false;
      if (key === "rejected" && entry?.selectionStatus !== "rejected") return false;
      if (key === "prototype_only" && entry?.maturity !== "prototype_only") return false;
      if (key === "commercial_candidate" && entry?.maturity !== "commercial_candidate") return false;
    }
    return true;
  };

  const filtered = present.filter(matches);

  // Group by design-block category.
  const groups = useMemo(() => {
    const byCat = new Map<string, ComponentMapping[]>();
    for (const m of filtered) {
      const cat = project.blocks.find((b) => b.id === m.blockId)?.category ?? "other";
      const arr = byCat.get(cat) ?? [];
      arr.push(m);
      byCat.set(cat, arr);
    }
    return [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered, project.blocks]);

  const toggle = (key: FilterKey) => {
    const next = new Set(active);
    next.has(key) ? next.delete(key) : next.add(key);
    setActive(next);
  };

  const openMapping = mappings.find((m) => m.blockId === openBlockId) ?? null;

  const questionsText = useMemo(
    () =>
      questions
        .map((q) => `## ${q.role} (${blockName(q.blockId)})\n${q.questions.map((x) => `- ${x}`).join("\n")}`)
        .join("\n\n"),
    [questions, blockName],
  );

  const addQuestionsToProject = () => {
    const flat = questions.flatMap((q) => q.questions);
    const existing = new Set(project.reviewQuestions.map((r) => r.question));
    const toAdd = flat.filter((q) => !existing.has(q)).map((q, i) => ({ id: `cq_${Date.now()}_${i}`, question: q, category: "Component selection", relatedBlockIds: [] }));
    if (toAdd.length === 0) {
      setStatus("All component questions are already in the review pack.");
      return;
    }
    patchProject({ reviewQuestions: [...project.reviewQuestions, ...toAdd] });
    setStatus(`Added ${toAdd.length} component review question(s) to the review pack.`);
  };

  const errorCount = issues.filter((i) => i.severity === "error" || i.severity === "critical").length;
  const warnCount = issues.filter((i) => i.severity === "warning").length;

  return (
    <div>
      <PanelHeader
        title="Component Mapping"
        description="Map hardware blocks to candidate parts, KiCad symbols/footprints and SKiDL placeholders. Decision-support for engineering review — not a live supplier/pricing tool."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="orange">{errorCount} readiness error{errorCount === 1 ? "" : "s"}</Badge>
            <Badge tone="amber">{warnCount} warning{warnCount === 1 ? "" : "s"}</Badge>
            <Button onClick={resetComponentMapping} title="Restore default candidate mappings">
              <RotateCcw size={13} /> Reset
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
        <SummaryCard icon={<Cpu size={17} className="text-greenhouse-700" />} tone="bg-greenhouse-100" label="Critical components selected" value={`${summary.criticalComponentsSelected}/${summary.criticalComponentsTotal}`} />
        <SummaryCard icon={<AlertTriangle size={17} className="text-orange-600" />} tone="bg-orange-100" label="Exact parts still missing" value={String(summary.exactPartsMissing)} />
        <SummaryCard icon={<Footprints size={17} className="text-amber-600" />} tone="bg-amber-100" label="Footprints missing" value={String(summary.footprintsMissing)} />
        <SummaryCard icon={<ShieldAlert size={17} className="text-red-600" />} tone="bg-red-100" label="High-risk mappings" value={String(summary.highRiskMappings)} />
        <SummaryCard icon={<FlaskConical size={17} className="text-violet-600" />} tone="bg-violet-100" label="Prototype-only selected" value={String(summary.prototypeOnlySelected)} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => toggle(f.key)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              active.has(f.key) ? "border-greenhouse-500 bg-greenhouse-600 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"
            }`}
          >
            {f.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => setShowQuestions((v) => !v)}>
            <HelpCircle size={13} /> {showQuestions ? "Hide" : "Generate"} component review questions
          </Button>
        </div>
      </div>

      {status && <p className="mb-3 text-xs text-greenhouse-600">{status}</p>}

      {showQuestions && (
        <Card className="mb-4 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-700">Component review questions ({questions.length} high-risk mapping{questions.length === 1 ? "" : "s"})</h3>
            <div className="flex items-center gap-2">
              <Button
                onClick={async () => {
                  setCopied(await copyToClipboard(questionsText));
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />} Copy
              </Button>
              <Button onClick={addQuestionsToProject} variant="primary">
                <Plus size={13} /> Add to review pack
              </Button>
            </div>
          </div>
          {questions.length === 0 ? (
            <p className="text-xs text-slate-500">No high-risk mappings — nothing to ask yet.</p>
          ) : (
            <div className="space-y-3">
              {questions.map((q) => (
                <div key={q.blockId}>
                  <div className="text-xs font-semibold text-slate-700">
                    {q.role} <span className="font-normal text-slate-400">· {blockName(q.blockId)}</span>
                  </div>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
                    {q.questions.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <div className={`grid grid-cols-1 gap-4 ${openMapping ? "xl:grid-cols-[minmax(0,1fr)_minmax(360px,440px)]" : ""}`}>
        <div className="space-y-5">
          {groups.map(([cat, items]) => (
            <div key={cat}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{cat.replace(/_/g, " ")}</h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {items.map((m) => (
                  <ComponentCard
                    key={m.blockId}
                    mapping={m}
                    library={library}
                    blockName={blockName(m.blockId)}
                    selected={openBlockId === m.blockId}
                    onOpen={() => setOpenBlockId(m.blockId)}
                  />
                ))}
              </div>
            </div>
          ))}
          {filtered.length === 0 && <p className="text-sm text-slate-400">No components match the active filters.</p>}
        </div>

        {openMapping && (
          <div className="xl:sticky xl:top-4 xl:h-[calc(100vh-2rem)]">
            <ComponentMapper mapping={openMapping} blockName={blockName(openMapping.blockId)} onClose={() => setOpenBlockId(null)} />
          </div>
        )}
      </div>
    </div>
  );
}
