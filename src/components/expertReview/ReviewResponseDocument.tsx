import { useMemo, useState } from "react";
import { Copy, Check, Download } from "lucide-react";
import type { Project } from "@/types/schema";
import { Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import {
  REVIEWER_ROLES,
  REVIEWER_ROLE_LABEL,
  generateReviewResponse,
  type ExpertAction,
  type ExpertFeedbackItem,
  type ExpertReviewSession,
  type ReviewerRole,
} from "@/lib/expertReview";

export function ReviewResponseDocument({
  session,
  items,
  actions,
  revisionCode,
  project,
  onUpdateSession,
}: {
  session: ExpertReviewSession;
  items: ExpertFeedbackItem[];
  actions: ExpertAction[];
  revisionCode: string;
  project: Project;
  onUpdateSession: (patch: Partial<ExpertReviewSession>) => void;
}) {
  const [copied, setCopied] = useState(false);
  const doc = useMemo(() => generateReviewResponse(session, items, actions, revisionCode), [session, items, actions, revisionCode]);

  const copy = async () => {
    const ok = await copyToClipboard(doc);
    setCopied(ok);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Field label="Reviewer name">
          <TextInput value={session.reviewerName} onChange={(e) => onUpdateSession({ reviewerName: e.target.value })} />
        </Field>
        <Field label="Reviewer role">
          <Select value={session.reviewerRole} onChange={(v) => onUpdateSession({ reviewerRole: v as ReviewerRole })} options={REVIEWER_ROLES.map((r) => ({ value: r, label: REVIEWER_ROLE_LABEL[r] }))} />
        </Field>
        <Field label="Organization">
          <TextInput value={session.organization} onChange={(e) => onUpdateSession({ organization: e.target.value })} />
        </Field>
      </div>
      <Field label="Review summary">
        <TextArea rows={2} value={session.summary} onChange={(e) => onUpdateSession({ summary: e.target.value })} />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />} Copy</Button>
        <Button variant="primary" onClick={() => downloadTextFile(makeFilename(project, `expert_review_response_${session.reviewCode}`, "md"), doc, "text/markdown")}>
          <Download size={14} /> Download response
        </Button>
      </div>

      <pre className="max-h-[420px] overflow-auto rounded-lg border border-greenhouse-100 bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">{doc}</pre>
    </div>
  );
}
