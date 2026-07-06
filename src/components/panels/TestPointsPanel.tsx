import { Plus, Trash2, Check, AlertTriangle } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, PanelHeader, SectionCard, Th, TextInput } from "@/components/ui";

const REQUIRED_SIGNALS: { label: string; re: RegExp }[] = [
  { label: "5V", re: /5\s*v|vbus/i },
  { label: "3.3V", re: /3\.?3|3v3/i },
  { label: "GND", re: /gnd|ground/i },
  { label: "Soil ADC", re: /soil|adc/i },
  { label: "I2C SDA", re: /sda/i },
  { label: "I2C SCL", re: /scl/i },
  { label: "UART TX", re: /tx/i },
  { label: "UART RX", re: /rx/i },
];

export function TestPointsPanel() {
  const project = useProjectStore((s) => s.project);
  const updateTestPoint = useProjectStore((s) => s.updateTestPoint);
  const addTestPoint = useProjectStore((s) => s.addTestPoint);
  const removeTestPoint = useProjectStore((s) => s.removeTestPoint);
  const name = (id?: string) => (id ? project.blocks.find((b) => b.id === id)?.name ?? id : "—");

  const has = (re: RegExp) => project.testPoints.some((t) => re.test(`${t.label} ${t.signal}`));

  return (
    <div>
      <PanelHeader
        title="Test Points"
        description="Probe pads for the key rails/signals during bring-up."
        actions={
          <Button variant="primary" onClick={addTestPoint}>
            <Plus size={14} /> Add test point
          </Button>
        }
      />
      <div className="space-y-4">
        <SectionCard title="Required test-point checklist">
          <div className="flex flex-wrap gap-2">
            {REQUIRED_SIGNALS.map((s) => {
              const present = has(s.re);
              return (
                <span key={s.label} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${present ? "border-greenhouse-200 bg-greenhouse-100 text-greenhouse-800" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                  {present ? <Check size={13} /> : <AlertTriangle size={13} />}
                  {s.label}
                </span>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard title={`Test points (${project.testPoints.length})`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-greenhouse-100">
                  <Th>Label</Th>
                  <Th>Signal</Th>
                  <Th>Location</Th>
                  <Th>Req</Th>
                  <Th>Reason</Th>
                  <Th> </Th>
                </tr>
              </thead>
              <tbody>
                {project.testPoints.map((t) => (
                  <tr key={t.id} className="border-b border-greenhouse-50 align-top">
                    <td className="w-36 py-2 pr-3">
                      <TextInput value={t.label} onChange={(e) => updateTestPoint(t.id, { label: e.target.value })} />
                    </td>
                    <td className="py-2 pr-3">
                      <TextInput value={t.signal} onChange={(e) => updateTestPoint(t.id, { signal: e.target.value })} />
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone="slate">{name(t.locationBlockId)}</Badge>
                    </td>
                    <td className="py-2 pr-3 text-center">
                      <input type="checkbox" checked={t.required} onChange={(e) => updateTestPoint(t.id, { required: e.target.checked })} className="h-4 w-4 accent-greenhouse-600" />
                    </td>
                    <td className="py-2 pr-3">
                      <TextInput value={t.reason} onChange={(e) => updateTestPoint(t.id, { reason: e.target.value })} />
                    </td>
                    <td className="py-2">
                      <button onClick={() => removeTestPoint(t.id)} className="rounded-md p-1.5 text-red-500 hover:bg-red-50" title="Remove">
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
