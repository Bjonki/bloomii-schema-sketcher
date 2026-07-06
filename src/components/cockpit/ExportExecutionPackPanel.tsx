import { useState } from "react";
import { Package, FileDown } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  buildExecutionPackManifest,
  exportReadinessSummaryMarkdown,
  generateFullExecutionPackBundle,
  type CockpitInput,
} from "@/lib/cockpit";

export function ExportExecutionPackPanel({ input }: { input: CockpitInput }) {
  const [msg, setMsg] = useState("");

  const exportFullPack = () => {
    const bundle = generateFullExecutionPackBundle(input);
    const manifest = buildExecutionPackManifest(input);
    downloadTextFile(makeFilename(input.project, "bloomii_execution_pack", "txt"), bundle, "text/plain");
    downloadTextFile(makeFilename(input.project, "execution_pack_manifest", "json"), JSON.stringify(manifest, null, 2), "application/json");
    setMsg(`Exported the full execution pack (${manifest.includedArtifacts.length} artifacts) + manifest.`);
  };

  const exportReadiness = () => {
    downloadTextFile(makeFilename(input.project, "readiness_summary", "md"), exportReadinessSummaryMarkdown(input), "text/markdown");
    setMsg("Exported readiness_summary.md");
  };

  return (
    <Card className="p-4">
      <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
        <Package size={15} className="text-greenhouse-600" /> Export full execution pack
      </h3>
      <p className="mb-2 text-[11px] text-slate-500">
        Expert-review + PCB-prep + prototype-prep + pilot-prep artifacts as one bundle + a JSON manifest. This is NOT a manufacturing-ready release.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={exportFullPack}><Package size={14} /> Full execution pack + manifest</Button>
        <Button onClick={exportReadiness}><FileDown size={14} /> readiness_summary.md</Button>
      </div>
      {msg && <p className="mt-2 text-xs text-greenhouse-700">{msg}</p>}
    </Card>
  );
}
