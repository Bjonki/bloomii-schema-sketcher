import { Download, FileText } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Button, Card } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { SENSOR_TYPE_LABEL, buildLogTemplateCsv, buildLogTemplateMarkdown } from "@/lib/sensorQuality";

export function CalibrationLogTemplate() {
  const project = useProjectStore((s) => s.project);
  const templates = useProjectStore((s) => s.calibrationLogTemplates);

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Blank field-test log templates — download as CSV to fill in during calibration/testing.</p>
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {templates.map((t) => (
          <Card key={t.id} className="p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-800">{t.title}</div>
                <div className="text-[11px] text-slate-400">{SENSOR_TYPE_LABEL[t.sensorType]} · {t.fileBaseName}.csv</div>
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {t.fields.map((f) => <span key={f} className="rounded bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">{f}</span>)}
            </div>
            <div className="mt-2 flex gap-1.5">
              <Button onClick={() => downloadTextFile(makeFilename(project, t.fileBaseName, "csv"), buildLogTemplateCsv(t), "text/csv")}><Download size={12} /> CSV</Button>
              <Button onClick={() => downloadTextFile(makeFilename(project, t.fileBaseName, "md"), buildLogTemplateMarkdown(t), "text/markdown")}><FileText size={12} /> Markdown</Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
