import { useMemo, useState } from "react";
import { Copy, Check, Download, FileText } from "lucide-react";
import type { Project } from "@/types/schema";
import { Button, Field, TextArea } from "@/components/ui";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import {
  generateReleaseNotes,
  type HardwareChange,
  type HardwareRevision,
  type ReadinessGateResult,
} from "@/lib/revisions";

export function ReleaseNotesPanel({
  revision,
  changes,
  gates,
  project,
  onUpdateRevision,
}: {
  revision: HardwareRevision;
  changes: HardwareChange[];
  gates: ReadinessGateResult[];
  project: Project;
  onUpdateRevision: (patch: Partial<HardwareRevision>) => void;
}) {
  const [copied, setCopied] = useState(false);
  const notes = useMemo(() => generateReleaseNotes(revision, changes, gates), [revision, changes, gates]);

  const copy = async () => {
    const ok = await copyToClipboard(notes);
    setCopied(ok);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Field label="Known issues (one per line)">
          <TextArea
            rows={4}
            value={revision.knownIssues.join("\n")}
            onChange={(e) => onUpdateRevision({ knownIssues: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })}
            placeholder="Document what is not yet resolved…"
          />
        </Field>
        <Field label="Approval notes">
          <TextArea rows={4} value={revision.approvalNotes} onChange={(e) => onUpdateRevision({ approvalNotes: e.target.value })} placeholder="Expert-review sign-off / accepted deviations…" />
        </Field>
        <Field label="Manufacturing notes">
          <TextArea rows={4} value={revision.manufacturingNotes} onChange={(e) => onUpdateRevision({ manufacturingNotes: e.target.value })} placeholder="Fab/assembly notes for this revision…" />
        </Field>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => onUpdateRevision({ releaseNotes: notes })}>
          <FileText size={14} /> Save generated notes to revision
        </Button>
        <Button onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />} Copy</Button>
        <Button onClick={() => downloadTextFile(makeFilename(project, `revision_release_notes_${revision.revisionCode}`, "md"), notes, "text/markdown")}>
          <Download size={14} /> Download
        </Button>
      </div>

      <pre className="max-h-[380px] overflow-auto rounded-lg border border-greenhouse-100 bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">{notes}</pre>
    </div>
  );
}
