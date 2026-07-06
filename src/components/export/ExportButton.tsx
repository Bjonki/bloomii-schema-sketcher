import { useState } from "react";
import { Copy, Download, Check } from "lucide-react";
import type { ReactNode } from "react";
import type { ExportContext, ExportDef } from "@/lib/export";
import { copyToClipboard, downloadTextFile } from "@/lib/export";

export function ExportButton({
  def,
  ctx,
  icon,
  selected,
  onSelect,
  onDownloaded,
}: {
  def: ExportDef;
  ctx: ExportContext;
  icon: ReactNode;
  selected: boolean;
  onSelect: () => void;
  onDownloaded: (filename: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  const download = () => {
    const filename = def.filename(ctx);
    downloadTextFile(filename, def.build(ctx), def.mimeType);
    onDownloaded(filename);
  };

  const copy = async () => {
    setCopied(await copyToClipboard(def.build(ctx)));
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      onClick={onSelect}
      className={`cursor-pointer rounded-xl border bg-white p-3 shadow-card transition-colors ${
        selected ? "border-greenhouse-400 ring-2 ring-greenhouse-100" : "border-greenhouse-100 hover:border-greenhouse-300"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-greenhouse-50 text-greenhouse-600">{icon}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-700">{def.label}</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{def.description}</p>
          <p className="mt-1 truncate font-mono text-[10px] text-slate-400">{def.filename(ctx)}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <button
              onClick={(e) => {
                e.stopPropagation();
                download();
              }}
              className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white hover:bg-greenhouse-700"
            >
              <Download size={12} /> Download
            </button>
            {def.copyable && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  copy();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
