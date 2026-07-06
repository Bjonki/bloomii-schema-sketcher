import { useState } from "react";
import { ClipboardPaste, Sparkles, FileText } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import { REVIEWER_ROLES, REVIEWER_ROLE_LABEL, type ReviewerRole } from "@/lib/expertReview";

const EXAMPLE = `- The soil probe signal should not go straight into the ADC; add series resistance + RC filtering and clamp diodes.
- Do not use an ADC2 pin for the soil input while Wi-Fi is active.
- USB-C needs correct CC pull-down resistors or it may not draw power.
- The temperature sensor cannot sit next to the regulator — it will read high.
- Consider a slightly larger regulator; the current one looks undersized for Wi-Fi bursts.
- Is the antenna keepout large enough for this module?`;

export function FeedbackImportPanel({ onImported }: { onImported?: () => void }) {
  const importExpertFeedback = useProjectStore((s) => s.importExpertFeedback);
  const [raw, setRaw] = useState("");
  const [title, setTitle] = useState("");
  const [reviewerName, setReviewerName] = useState("");
  const [reviewerRole, setReviewerRole] = useState<ReviewerRole>("electronics_engineer");
  const [organization, setOrganization] = useState("");
  const [summary, setSummary] = useState("");
  const [status, setStatus] = useState("");

  const doImport = () => {
    if (raw.trim().length < 3) {
      setStatus("Paste some feedback text first.");
      return;
    }
    const msg = importExpertFeedback({ rawText: raw, title, reviewerName, reviewerRole, organization, summary });
    setStatus(msg);
    setRaw("");
    setTitle("");
    setReviewerName("");
    setOrganization("");
    setSummary("");
    onImported?.();
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <Field label="Review title">
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Electronics review of Rev 0.1" />
        </Field>
        <Field label="Reviewer name">
          <TextInput value={reviewerName} onChange={(e) => setReviewerName(e.target.value)} placeholder="e.g. J. Smith" />
        </Field>
        <Field label="Reviewer role">
          <Select value={reviewerRole} onChange={(v) => setReviewerRole(v as ReviewerRole)} options={REVIEWER_ROLES.map((r) => ({ value: r, label: REVIEWER_ROLE_LABEL[r] }))} />
        </Field>
        <Field label="Organization">
          <TextInput value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder="Optional" />
        </Field>
      </div>

      <Field label="Review summary (optional)">
        <TextInput value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="One-line summary of the review" />
      </Field>

      <Field label="Paste feedback (email, bullet comments, meeting notes, PCB designer notes…)" hint="Each bullet, numbered item, or labelled line becomes a feedback item. Classification is a deterministic first pass you can correct.">
        <TextArea rows={10} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="- Comment one…&#10;- Comment two…" />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={doImport}><ClipboardPaste size={14} /> Import & classify</Button>
        <Button onClick={() => setRaw(EXAMPLE)}><FileText size={14} /> Load example</Button>
      </div>
      <p className="flex items-start gap-1.5 text-xs text-slate-500"><Sparkles size={13} className="mt-0.5 shrink-0 text-greenhouse-500" /> Classification never modifies your project. You confirm each action before anything changes.</p>
      {status && <p className="text-xs text-greenhouse-700">{status}</p>}
    </div>
  );
}
