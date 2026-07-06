import { useProjectStore } from "@/store/useProjectStore";
import { Badge, PanelHeader, SectionCard } from "@/components/ui";
import { RISK_TONE } from "@/components/options";

export function ReviewPackPanel() {
  const project = useProjectStore((s) => s.project);

  const checklist = [
    "Resolve every critical + error finding",
    "Have a qualified hardware engineer review this pack",
    "Confirm ESP32 module + antenna keepout",
    "Confirm 3.3V regulator sizing for Wi-Fi peaks",
    "Finalise soil probe connector + analog protection",
    "Bench-prototype on dev boards before PCB",
    "Run greenhouse validation (humidity, sun, Wi-Fi, soil)",
    "Freeze Rev 0.1 scope, then draw the schematic + PCB",
  ];

  return (
    <div>
      <PanelHeader title="Review Pack" description="Everything an electronics reviewer needs to critique the architecture." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Expert-review questions">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
            {project.reviewQuestions.map((q) => (
              <li key={q.id}>{q.question}</li>
            ))}
          </ol>
        </SectionCard>

        <SectionCard title="Risk register">
          <ul className="space-y-2">
            {project.risks.map((r) => (
              <li key={r.id} className="rounded-lg border border-greenhouse-50 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-700">{r.title}</span>
                  <Badge tone={RISK_TONE[r.severity]}>{r.severity}</Badge>
                </div>
                {r.mitigation && <p className="mt-1 text-xs text-slate-500">Mitigation: {r.mitigation}</p>}
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Next-step checklist">
          <ul className="space-y-1.5">
            {checklist.map((c) => (
              <li key={c} className="flex items-start gap-2 text-sm text-slate-600">
                <span className="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded border border-greenhouse-300" />
                {c}
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Architecture summary">
          <p className="text-sm leading-relaxed text-slate-600">{project.productContext}</p>
          <p className="mt-2 text-xs text-slate-500">
            {project.blocks.filter((b) => b.status !== "excluded").length} active blocks · {project.nets.length} nets ·{" "}
            {project.powerRails.length} power rails · lifecycle: {project.lifecycleStage}.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
