import { useMemo } from "react";
import { MessageSquareText } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Card } from "@/components/ui";
import { buildAdvisorQuestions } from "@/lib/compliance";

export function RegulatoryQuestionList() {
  const areas = useProjectStore((s) => s.complianceAreas);
  const risks = useProjectStore((s) => s.complianceRisks);
  const groups = useMemo(() => buildAdvisorQuestions(areas, risks), [areas, risks]);

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Draft questions to bring to qualified advisors. This is a starting point, not a complete or authoritative list.</p>
      {groups.length === 0 && <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No advisor questions generated.</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.role} className="p-3">
            <div className="mb-2 flex items-center gap-1.5">
              <MessageSquareText size={15} className="text-violet-600" />
              <h3 className="text-sm font-semibold text-slate-800">{g.roleLabel}</h3>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">{g.questions.length}</span>
            </div>
            <ul className="space-y-1.5">
              {g.questions.map((q, i) => (
                <li key={i} className="text-xs text-slate-600">
                  <span className="text-slate-400">({q.areaName})</span> {q.question}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
