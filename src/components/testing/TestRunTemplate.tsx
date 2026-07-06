import { useState } from "react";
import { Copy, Check, Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { exportTestRunSheet } from "@/lib/testing";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { Card } from "@/components/ui";

/** Preview + export the fill-in test run sheet. */
export function TestRunTemplate() {
  const project = useProjectStore((s) => s.project);
  const plan = useProjectStore((s) => s.testPlan);
  const [copied, setCopied] = useState(false);

  const content = exportTestRunSheet(plan);
  const filename = makeFilename(project, "test_run_sheet", "md");

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-greenhouse-100 px-3 py-2">
        <span className="text-sm font-semibold text-slate-700">Test run sheet</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={async () => {
              if (await copyToClipboard(content)) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
            className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
          </button>
          <button onClick={() => downloadTextFile(filename, content, "text/markdown")} className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white hover:bg-greenhouse-700">
            <Download size={12} /> Download
          </button>
        </div>
      </div>
      <pre className="max-h-[60vh] overflow-auto bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
        <code>{content}</code>
      </pre>
    </Card>
  );
}
