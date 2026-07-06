import { useMemo, useState } from "react";
import { File, Folder, Copy, Check, Download } from "lucide-react";
import type { GeneratedFile } from "@/lib/firmware";
import { copyToClipboard, downloadTextFile } from "@/lib/export";
import { Card } from "@/components/ui";

const MIME: Record<GeneratedFile["language"], string> = {
  cpp: "text/x-c++src",
  c: "text/x-csrc",
  ini: "text/plain",
  markdown: "text/markdown",
  header: "text/x-c++hdr",
  text: "text/plain",
};

/** File tree + selected file content with copy/download. */
export function FirmwarePreview({ files, rootName }: { files: GeneratedFile[]; rootName: string }) {
  const [selected, setSelected] = useState(files[0]?.path ?? "");
  const [copied, setCopied] = useState(false);

  const current = useMemo(() => files.find((f) => f.path === selected) ?? files[0], [files, selected]);

  const copy = async () => {
    if (current && (await copyToClipboard(current.content))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };
  const download = () => {
    if (!current) return;
    const base = current.path.replace(/[\/]/g, "_");
    downloadTextFile(base, current.content, MIME[current.language]);
  };

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
      <Card className="max-h-[70vh] overflow-y-auto p-2">
        <div className="mb-1 flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-slate-500">
          <Folder size={13} /> {rootName}/
        </div>
        <ul className="space-y-0.5">
          {files.map((f) => (
            <li key={f.path}>
              <button
                onClick={() => setSelected(f.path)}
                className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs transition-colors ${
                  current?.path === f.path ? "bg-greenhouse-100 text-greenhouse-800" : "text-slate-600 hover:bg-greenhouse-50"
                }`}
              >
                <File size={12} className="shrink-0 text-slate-400" />
                <span className="truncate font-mono">{f.path}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="flex min-h-[40vh] flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-greenhouse-100 px-3 py-2">
          <span className="truncate font-mono text-xs text-slate-500">{current?.path}</span>
          <div className="flex items-center gap-1.5">
            <button onClick={copy} className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50">
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
            </button>
            <button onClick={download} className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white hover:bg-greenhouse-700">
              <Download size={12} /> File
            </button>
          </div>
        </div>
        <pre className="flex-1 overflow-auto bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
          <code>{current?.content}</code>
        </pre>
      </Card>
    </div>
  );
}
