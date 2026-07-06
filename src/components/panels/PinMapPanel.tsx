import { AlertTriangle } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, PanelHeader, SectionCard, Th, TextInput } from "@/components/ui";

const ADC2_PINS = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27];

function isAdc2(pin: string): boolean {
  const m = pin.match(/gpio\s*(\d+)/i);
  return !!m && ADC2_PINS.includes(Number(m[1]));
}

export function PinMapPanel() {
  const project = useProjectStore((s) => s.project);
  const updatePin = useProjectStore((s) => s.updatePin);
  const name = (id?: string) => (id ? project.blocks.find((b) => b.id === id)?.name ?? id : "—");

  return (
    <div>
      <PanelHeader title="Pin Map" description="MCU pin assignments. The soil ADC must use an ADC1-capable pin while Wi-Fi is active." />
      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-greenhouse-100">
                <Th>MCU pin</Th>
                <Th>Function</Th>
                <Th>Connected to</Th>
                <Th>Req</Th>
                <Th>Constraints</Th>
              </tr>
            </thead>
            <tbody>
              {project.pinMap.map((p) => {
                const soil = /soil/i.test(`${p.function} ${p.connectedToBlockId ?? ""}`) || p.connectedToBlockId === "soil_protection";
                const adc2Warning = soil && isAdc2(p.mcuPin) && !/adc1/i.test(p.constraints ?? "");
                return (
                  <tr key={p.id} className={`border-b border-greenhouse-50 align-top ${soil ? "bg-violet-50/40" : ""}`}>
                    <td className="w-40 py-2 pr-3">
                      <TextInput value={p.mcuPin} onChange={(e) => updatePin(p.id, { mcuPin: e.target.value })} />
                      {adc2Warning && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-red-600">
                          <AlertTriangle size={12} /> ADC2 — unusable with Wi-Fi
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <TextInput value={p.function} onChange={(e) => updatePin(p.id, { function: e.target.value })} />
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {name(p.connectedToBlockId)}
                      {soil && <Badge tone="violet">ADC1 required</Badge>}
                    </td>
                    <td className="py-2 pr-3 text-center">
                      <input type="checkbox" checked={p.required} onChange={(e) => updatePin(p.id, { required: e.target.checked })} className="h-4 w-4 accent-greenhouse-600" />
                    </td>
                    <td className="py-2 pr-3">
                      <TextInput value={p.constraints ?? ""} onChange={(e) => updatePin(p.id, { constraints: e.target.value })} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
