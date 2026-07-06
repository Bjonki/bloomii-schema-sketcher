import { useMemo, useState } from "react";
import { Copy, Download, Check, Clock } from "lucide-react";
import type { ExportContext, ExportDef } from "@/lib/export";
import { copyToClipboard, downloadTextFile } from "@/lib/export";

export function ExportPreview({ def, ctx }: { def: ExportDef; ctx: ExportContext }) {
  const [copied, setCopied] = useState(false);
  const content = useMemo(() => def.preview(ctx), [def, ctx]);
  const filename = def.filename(ctx);
  const generatedAt = useMemo(() => new Date().toLocaleString(), [content]);

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl border border-greenhouse-100 bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-greenhouse-100 px-3 py-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-700">{def.label}</h3>
          <p className="flex items-center gap-1 font-mono text-[10px] text-slate-400">
            {filename} · <Clock size={10} /> {generatedAt}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => downloadTextFile(filename, def.build(ctx), def.mimeType)}
            className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white hover:bg-greenhouse-700"
          >
            <Download size={12} /> Download
          </button>
          {def.copyable && (
            <button
              onClick={async () => {
                setCopied(await copyToClipboard(def.build(ctx)));
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
            </button>
          )}
        </div>
      </div>
      <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap p-3 text-[11px] leading-relaxed text-slate-700">{content}</pre>
    </div>
  );
}
