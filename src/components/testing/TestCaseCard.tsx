import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Project } from "@/types/schema";
import { useProjectStore } from "@/store/useProjectStore";
import type { TestCase, TestStatus } from "@/lib/testing";
import { CATEGORY_LABEL, PRIORITY_LABEL, STATUS_LABEL } from "@/lib/testing";
import { Badge, Select, TextArea, type Tone } from "@/components/ui";

const STATUS_TONE: Record<TestStatus, Tone> = {
  not_started: "slate",
  in_progress: "blue",
  passed: "green",
  failed: "red",
  blocked: "orange",
  deferred: "slate",
};
const PRIORITY_TONE: Record<TestCase["priority"], Tone> = { must: "red", should: "amber", could: "slate" };

const STATUS_OPTIONS = (Object.keys(STATUS_LABEL) as TestStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }));

/** Collapsible test case card with an inline status + notes editor. */
export function TestCaseCard({ testCase, project }: { testCase: TestCase; project: Project }) {
  const update = useProjectStore((s) => s.updateTestCase);
  const [open, setOpen] = useState(false);
  const blockName = (id: string) => project.blocks.find((b) => b.id === id)?.name ?? id;
  const riskName = (id: string) => project.risks.find((r) => r.id === id)?.title ?? id;

  return (
    <div className="rounded-xl border border-greenhouse-100 bg-white shadow-card">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
        {open ? <ChevronDown size={15} className="shrink-0 text-slate-400" /> : <ChevronRight size={15} className="shrink-0 text-slate-400" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] text-slate-400">{testCase.id}</span>
            <span className="text-sm font-semibold text-slate-700">{testCase.title}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">{CATEGORY_LABEL[testCase.category]}</div>
        </div>
        <Badge tone={PRIORITY_TONE[testCase.priority]}>{PRIORITY_LABEL[testCase.priority]}</Badge>
        <Badge tone={STATUS_TONE[testCase.status]}>{STATUS_LABEL[testCase.status]}</Badge>
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-greenhouse-100 px-3 py-3 text-sm text-slate-600">
          <p><span className="font-semibold text-slate-700">Purpose:</span> {testCase.purpose}</p>
          {testCase.setup && <p><span className="font-semibold text-slate-700">Setup:</span> {testCase.setup}</p>}
          {testCase.equipment.length > 0 && <p><span className="font-semibold text-slate-700">Equipment:</span> {testCase.equipment.join(", ")}</p>}
          {testCase.steps.length > 0 && (
            <div>
              <span className="font-semibold text-slate-700">Steps:</span>
              <ol className="mt-0.5 list-decimal space-y-0.5 pl-5 text-xs">
                {testCase.steps.map((s, i) => <li key={i}>{s}</li>)}
              </ol>
            </div>
          )}
          {testCase.dataToRecord.length > 0 && <p className="text-xs"><span className="font-semibold text-slate-700">Record:</span> {testCase.dataToRecord.join(", ")}</p>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50/50 p-2 text-xs"><span className="font-semibold text-greenhouse-700">Pass:</span> {testCase.passCriteria}</p>
            <p className="rounded-lg border border-red-100 bg-red-50/50 p-2 text-xs"><span className="font-semibold text-red-700">Fail:</span> {testCase.failCriteria}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {testCase.relatedBlocks.map((b) => <Badge key={b} tone="slate">{blockName(b)}</Badge>)}
            {testCase.relatedRisks.map((r) => <Badge key={r} tone="orange">{riskName(r)}</Badge>)}
            <Badge tone="blue">{testCase.expectedDuration}</Badge>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[160px_1fr]">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Status</span>
              <Select value={testCase.status} onChange={(v) => update(testCase.id, { status: v as TestStatus })} options={STATUS_OPTIONS} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Notes / result</span>
              <TextArea rows={2} value={testCase.notes} onChange={(e) => update(testCase.id, { notes: e.target.value })} />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
