import { Trash2, X, Sparkles, AlertTriangle } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { validateProject } from "@/lib/validation";
import { connectedNets } from "@/lib/layout";
import type { Block } from "@/types/schema";
import type { CopilotIntent } from "@/lib/copilot";
import { Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import {
  CATEGORY_OPTIONS,
  PRIORITY_OPTIONS,
  RISK_OPTIONS,
  SIGNAL_OPTIONS,
  STATUS_OPTIONS,
  ZONE_OPTIONS,
} from "@/components/options";

/** Map a block to the most relevant Copilot review intent. */
function intentForBlock(block: Block): CopilotIntent {
  if (block.id === "esp32" || block.category === "mcu") return "pinmap_review";
  if (block.id.startsWith("soil") || block.id === "probe_power_switch") return "soil_review";
  if (block.category === "sensor" || block.id === "sensor_zone_note") return "greenhouse_reliability";
  if (block.id === "battery_sense") return "battery";
  if (block.id === "light_sensor") return "light_sensor";
  if (["power", "regulation", "protection"].includes(block.category)) return "top_risks";
  return "critique";
}

export function Inspector() {
  const project = useProjectStore((s) => s.project);
  const selectedBlockId = useProjectStore((s) => s.selectedBlockId);
  const selectedNetId = useProjectStore((s) => s.selectedNetId);
  const selectBlock = useProjectStore((s) => s.selectBlock);
  const selectNet = useProjectStore((s) => s.selectNet);
  const updateBlock = useProjectStore((s) => s.updateBlock);
  const removeBlock = useProjectStore((s) => s.removeBlock);
  const updateNet = useProjectStore((s) => s.updateNet);
  const removeNet = useProjectStore((s) => s.removeNet);
  const requestCopilotIntent = useProjectStore((s) => s.requestCopilotIntent);

  const block = project.blocks.find((b) => b.id === selectedBlockId) ?? null;
  const net = project.nets.find((n) => n.id === selectedNetId) ?? null;
  const results = validateProject(project);
  const blockIssues = block ? results.filter((r) => r.relatedBlockIds.includes(block.id)) : [];
  const netIssues = net ? results.filter((r) => r.relatedNetIds.includes(net.id)) : [];
  const blockNets = block ? connectedNets(project, block.id) : [];

  if (!block && !net) {
    return (
      <aside className="hidden w-72 shrink-0 border-l border-greenhouse-100 bg-white p-4 xl:block">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Inspector</h2>
        <p className="mt-3 text-sm text-slate-400">Select a block or net to see and edit its details.</p>
      </aside>
    );
  }

  return (
    <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-greenhouse-100 bg-white p-4 xl:block">
      {block && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Block inspector</h2>
            <button onClick={() => selectBlock(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
              <X size={14} />
            </button>
          </div>
          <Field label="Name">
            <TextInput value={block.name} onChange={(e) => updateBlock(block.id, { name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Category">
              <Select value={block.category} options={CATEGORY_OPTIONS} onChange={(v) => updateBlock(block.id, { category: v as never })} />
            </Field>
            <Field label="Zone">
              <Select value={block.zone} options={ZONE_OPTIONS} onChange={(v) => updateBlock(block.id, { zone: v as never })} />
            </Field>
            <Field label="Status">
              <Select value={block.status} options={STATUS_OPTIONS} onChange={(v) => updateBlock(block.id, { status: v as never })} />
            </Field>
            <Field label="Priority">
              <Select value={block.priority} options={PRIORITY_OPTIONS} onChange={(v) => updateBlock(block.id, { priority: v as never })} />
            </Field>
            <Field label="Risk">
              <Select value={block.riskLevel} options={RISK_OPTIONS} onChange={(v) => updateBlock(block.id, { riskLevel: v as never })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="X">
              <TextInput type="number" value={block.x} onChange={(e) => updateBlock(block.id, { x: Number(e.target.value) })} />
            </Field>
            <Field label="Y">
              <TextInput type="number" value={block.y} onChange={(e) => updateBlock(block.id, { y: Number(e.target.value) })} />
            </Field>
          </div>
          <Field label="Notes">
            <TextArea rows={4} value={block.notes ?? ""} onChange={(e) => updateBlock(block.id, { notes: e.target.value })} />
          </Field>
          <Field label="Candidate component">
            <TextInput
              value={block.candidateComponents[0] ?? ""}
              placeholder="e.g. SHT4x-class sensor"
              onChange={(e) => {
                const rest = block.candidateComponents.slice(1);
                updateBlock(block.id, { candidateComponents: e.target.value ? [e.target.value, ...rest] : rest });
              }}
            />
          </Field>
          {block.ports.length > 0 && (
            <div>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ports</div>
              <div className="flex flex-wrap gap-1">
                {block.ports.map((p) => (
                  <span key={p.id} className="rounded border border-greenhouse-100 bg-greenhouse-50/50 px-1.5 py-0.5 text-[10px] text-slate-600">
                    {p.label}
                  </span>
                ))}
              </div>
            </div>
          )}
          {blockNets.length > 0 && (
            <div>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Connected nets</div>
              <div className="space-y-0.5">
                {blockNets.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => selectNet(n.id)}
                    className="block w-full truncate text-left text-[11px] text-greenhouse-700 hover:underline"
                  >
                    {n.name} <span className="text-slate-400">· {n.signalClass}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {blockIssues.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
              <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                <AlertTriangle size={12} /> Validation warnings
              </div>
              <ul className="space-y-1 text-[11px] text-amber-800">
                {blockIssues.map((r) => (
                  <li key={r.id}>
                    <span className="font-medium">{r.title}:</span> {r.recommendation}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            onClick={() => requestCopilotIntent(intentForBlock(block))}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-greenhouse-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-greenhouse-700"
          >
            <Sparkles size={13} /> Ask Copilot about this block
          </button>
          <Button variant="danger" onClick={() => removeBlock(block.id)}>
            <Trash2 size={13} /> Remove block
          </Button>
        </div>
      )}

      {net && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Net inspector</h2>
            <button onClick={() => selectNet(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
              <X size={14} />
            </button>
          </div>
          <Field label="Name">
            <TextInput value={net.name} onChange={(e) => updateNet(net.id, { name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Signal class">
              <Select value={net.signalClass} options={SIGNAL_OPTIONS} onChange={(v) => updateNet(net.id, { signalClass: v as never })} />
            </Field>
            <Field label="Voltage">
              <TextInput value={net.voltage ?? ""} onChange={(e) => updateNet(net.id, { voltage: e.target.value })} />
            </Field>
          </div>
          <Field label="Protocol">
            <TextInput value={net.protocol ?? ""} placeholder="e.g. I2C, UART" onChange={(e) => updateNet(net.id, { protocol: e.target.value })} />
          </Field>
          <Field label="Source">
            <div className="text-xs text-slate-500">
              {project.blocks.find((b) => b.id === net.sourceBlockId)?.name}
              <span className="text-slate-400">.{net.sourcePortId}</span>
            </div>
          </Field>
          <Field label="Targets">
            <div className="space-y-0.5 text-xs text-slate-500">
              {net.targetBlockIds.map((t, i) => (
                <div key={i}>
                  {project.blocks.find((b) => b.id === t)?.name}
                  <span className="text-slate-400">.{net.targetPortIds[i]}</span>
                </div>
              ))}
            </div>
          </Field>
          {(net.riskFlags?.length ?? 0) > 0 && (
            <Field label="Risk flags">
              <div className="flex flex-wrap gap-1">
                {net.riskFlags!.map((f) => (
                  <span key={f} className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-700">
                    {f}
                  </span>
                ))}
              </div>
            </Field>
          )}
          {netIssues.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
              <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                <AlertTriangle size={12} /> Validation warnings
              </div>
              <ul className="space-y-1 text-[11px] text-amber-800">
                {netIssues.map((r) => (
                  <li key={r.id}>
                    <span className="font-medium">{r.title}:</span> {r.recommendation}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Field label="Notes">
            <TextArea rows={3} value={net.notes ?? ""} onChange={(e) => updateNet(net.id, { notes: e.target.value })} />
          </Field>
          <Button variant="danger" onClick={() => removeNet(net.id)}>
            <Trash2 size={13} /> Remove net
          </Button>
        </div>
      )}
    </aside>
  );
}
