import { FileText, Hash } from "lucide-react";
import { Badge } from "@/components/ui";
import { ARTIFACT_TYPE_LABELS, type SourceCitation } from "@/lib/knowledge";

/** Renders grounded source citations as compact, inspectable chips. */
export function SourceCitationView({
  citations,
  title = "Citations",
}: {
  citations: SourceCitation[];
  title?: string;
}) {
  if (citations.length === 0) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        No citations — treat any statement as unverified.
      </div>
    );
  }
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <ul className="space-y-1.5">
        {citations.map((c, i) => (
          <li key={`${c.artifactId}-${c.sectionTitle ?? ""}-${c.pageNumber ?? ""}-${i}`} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-xs">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-greenhouse-100 text-[10px] font-semibold text-greenhouse-800">
              {i + 1}
            </span>
            <FileText size={13} className="text-slate-400" />
            <span className="font-medium text-slate-700">{c.filename}</span>
            <Badge tone="blue">{ARTIFACT_TYPE_LABELS[c.artifactType]}</Badge>
            {c.sectionTitle && <span className="text-slate-500">§ {c.sectionTitle}</span>}
            {c.pageNumber != null && (
              <span className="inline-flex items-center gap-0.5 text-slate-400">
                <Hash size={11} />p.{c.pageNumber}
              </span>
            )}
            {c.revisionId && <span className="text-slate-400">rev {c.revisionId}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
