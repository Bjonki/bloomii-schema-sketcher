import { useState } from "react";
import { Plus, Trash2, Pencil } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, PanelHeader, SectionCard, Select, Th, TextInput } from "@/components/ui";
import { SIGNAL_OPTIONS } from "@/components/options";
import type { SignalClass } from "@/types/schema";

const SIGNAL_TONE: Record<SignalClass, "orange" | "slate" | "blue" | "violet" | "green" | "red"> = {
  power: "orange",
  ground: "slate",
  i2c: "blue",
  analog: "violet",
  gpio: "green",
  uart: "blue",
  reset: "red",
  boot: "violet",
  debug: "blue",
  note: "slate",
};

export function ConnectionsPanel() {
  const project = useProjectStore((s) => s.project);
  const updateNet = useProjectStore((s) => s.updateNet);
  const removeNet = useProjectStore((s) => s.removeNet);
  const addNet = useProjectStore((s) => s.addNet);
  const selectNet = useProjectStore((s) => s.selectNet);

  const activeBlocks = project.blocks.filter((b) => b.status !== "excluded");
  const name = (id: string) => project.blocks.find((b) => b.id === id)?.name ?? id;
  const portsOf = (id: string) => project.blocks.find((b) => b.id === id)?.ports ?? [];

  const [sb, setSb] = useState(activeBlocks[0]?.id ?? "");
  const [sp, setSp] = useState("");
  const [tb, setTb] = useState(activeBlocks[1]?.id ?? "");
  const [tp, setTp] = useState("");

  const create = () => {
    if (!sb || !sp || !tb || !tp) return;
    const port = portsOf(sb).find((p) => p.id === sp);
    addNet({
      name: port?.label ?? "NET",
      signalClass:
        port?.electricalType === "ground"
          ? "ground"
          : port?.electricalType === "power"
            ? "power"
            : port?.electricalType === "i2c"
              ? "i2c"
              : port?.electricalType === "analog"
                ? "analog"
                : port?.electricalType === "uart"
                  ? "uart"
                  : "gpio",
      sourceBlockId: sb,
      sourcePortId: sp,
      targetBlockIds: [tb],
      targetPortIds: [tp],
      riskFlags: [],
    });
    setSp("");
    setTp("");
  };

  return (
    <div>
      <PanelHeader title="Connections" description="Nets between block ports. Each net can fan out to several targets." />
      <div className="space-y-4">
        <SectionCard title="Add connection">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            <Select value={sb} onChange={(v) => { setSb(v); setSp(""); }} options={activeBlocks.map((b) => ({ value: b.id, label: b.name }))} />
            <Select value={sp} onChange={setSp} options={[{ value: "", label: "— source port —" }, ...portsOf(sb).map((p) => ({ value: p.id, label: p.label }))]} />
            <Select value={tb} onChange={(v) => { setTb(v); setTp(""); }} options={activeBlocks.map((b) => ({ value: b.id, label: b.name }))} />
            <Select value={tp} onChange={setTp} options={[{ value: "", label: "— target port —" }, ...portsOf(tb).map((p) => ({ value: p.id, label: p.label }))]} />
            <Button variant="primary" onClick={create} disabled={!sp || !tp}>
              <Plus size={14} /> Add net
            </Button>
          </div>
        </SectionCard>

        <SectionCard title={`Connections (${project.nets.length})`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-greenhouse-100">
                  <Th>Net</Th>
                  <Th>Signal</Th>
                  <Th>Voltage</Th>
                  <Th>Source</Th>
                  <Th>Targets</Th>
                  <Th> </Th>
                </tr>
              </thead>
              <tbody>
                {project.nets.map((n) => (
                  <tr key={n.id} className="border-b border-greenhouse-50 align-top">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => selectNet(n.id)} className="rounded p-1 text-slate-400 hover:bg-greenhouse-50 hover:text-greenhouse-700" title="Inspect">
                          <Pencil size={13} />
                        </button>
                        <TextInput value={n.name} onChange={(e) => updateNet(n.id, { name: e.target.value })} />
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      <Select value={n.signalClass} options={SIGNAL_OPTIONS} onChange={(v) => updateNet(n.id, { signalClass: v as never })} />
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={SIGNAL_TONE[n.signalClass]}>{n.voltage ?? n.protocol ?? "—"}</Badge>
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {name(n.sourceBlockId)}
                      <span className="text-slate-400">.{n.sourcePortId}</span>
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {n.targetBlockIds.map((t, i) => (
                        <div key={i}>
                          {name(t)}
                          <span className="text-slate-400">.{n.targetPortIds[i]}</span>
                        </div>
                      ))}
                    </td>
                    <td className="py-2">
                      <button onClick={() => removeNet(n.id)} className="rounded-md p-1.5 text-red-500 hover:bg-red-50" title="Remove">
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
