import { useMemo, useState } from "react";
import {
  MessageSquareText,
  Download,
  RotateCcw,
  LayoutList,
  ClipboardList,
  FileText,
  Upload,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, PanelHeader, SectionCard, Select } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  EXPERT_REVIEW_DISCLAIMER,
  SESSION_STATUS_LABEL,
  boardColumns,
  exportActionRegisterCsv,
  exportExpertReviewSummary,
  exportRevisionFeedbackTrace,
  exportUnresolvedCriticalFeedback,
  feedbackForRevision,
  summarizeFeedback,
  unresolvedCriticalFeedback,
} from "@/lib/expertReview";
import { FeedbackImportPanel } from "./FeedbackImportPanel";
import { FeedbackItemCard } from "./FeedbackItemCard";
import { FeedbackClassificationPanel } from "./FeedbackClassificationPanel";
import { FeedbackActionRegister } from "./FeedbackActionRegister";
import { ReviewResponseDocument } from "./ReviewResponseDocument";

type Tab = "import" | "board" | "actions" | "response";

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: "import", label: "Import & sessions", icon: <Upload size={14} /> },
  { key: "board", label: "Feedback board", icon: <LayoutList size={14} /> },
  { key: "actions", label: "Action register", icon: <ClipboardList size={14} /> },
  { key: "response", label: "Response document", icon: <FileText size={14} /> },
];

export function ExpertReviewPage() {
  const project = useProjectStore((s) => s.project);
  const sessions = useProjectStore((s) => s.expertReviewSessions);
  const items = useProjectStore((s) => s.expertFeedbackItems);
  const actions = useProjectStore((s) => s.expertActions);
  const activeExpertSessionId = useProjectStore((s) => s.activeExpertSessionId);
  const revisions = useProjectStore((s) => s.revisions);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);

  const updateFeedbackItem = useProjectStore((s) => s.updateFeedbackItem);
  const applyExpertAction = useProjectStore((s) => s.applyExpertAction);
  const setActiveExpertSession = useProjectStore((s) => s.setActiveExpertSession);
  const updateExpertSession = useProjectStore((s) => s.updateExpertSession);
  const removeExpertSession = useProjectStore((s) => s.removeExpertSession);
  const resetExpertReview = useProjectStore((s) => s.resetExpertReview);

  const [tab, setTab] = useState<Tab>("import");
  const [openId, setOpenId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const activeSession = sessions.find((s) => s.id === activeExpertSessionId) ?? sessions[sessions.length - 1];
  const scopedItems = activeSession ? items.filter((i) => i.sessionId === activeSession.id) : items;
  const scopedActions = actions.filter((a) => scopedItems.some((i) => i.id === a.feedbackItemId));

  const summary = useMemo(() => summarizeFeedback(items, actions), [items, actions]);
  const criticalOpen = useMemo(() => unresolvedCriticalFeedback(items), [items]);
  const revItems = useMemo(() => feedbackForRevision(items, currentRevisionId), [items, currentRevisionId]);
  const revisionCode = revisions.find((r) => r.id === currentRevisionId)?.revisionCode ?? project.revision;

  const openItem = openId ? items.find((i) => i.id === openId) ?? null : null;
  const openItemActions = openItem ? actions.filter((a) => a.feedbackItemId === openItem.id) : [];

  const actionCountFor = (itemId: string) => actions.filter((a) => a.feedbackItemId === itemId).length;

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  const columns = boardColumns(scopedItems);

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Expert Review"
        description="Import, classify, link, track and resolve feedback from electronics, PCB, firmware, ID, manufacturing and compliance experts."
        actions={
          <Button onClick={resetExpertReview} variant="amber"><RotateCcw size={14} /> Reset</Button>
        }
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <MessageSquareText size={14} className="mt-0.5 shrink-0" />
        <span>{EXPERT_REVIEW_DISCLAIMER}</span>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Card className="p-3"><div className="text-[11px] text-slate-500">Feedback items</div><div className="mt-0.5 text-lg font-bold text-slate-800">{summary.total}</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Unresolved critical</div><div className={`mt-0.5 text-lg font-bold ${summary.unresolvedCritical ? "text-red-600" : "text-slate-800"}`}>{summary.unresolvedCritical}</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Unresolved major+crit</div><div className={`mt-0.5 text-lg font-bold ${summary.unresolvedMajorOrCritical ? "text-orange-600" : "text-slate-800"}`}>{summary.unresolvedMajorOrCritical}</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Open actions</div><div className={`mt-0.5 text-lg font-bold ${summary.openActions ? "text-amber-600" : "text-slate-800"}`}>{summary.openActions}</div></Card>
      </div>

      {criticalOpen.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span><strong>{criticalOpen.length} unresolved critical item(s)</strong> — these should block PCB manufacture / pilot until addressed: {criticalOpen.map((i) => i.feedbackCode).join(", ")}.</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Session selector */}
      {sessions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Session:</span>
          <div className="w-72">
            <Select
              value={activeSession?.id ?? ""}
              onChange={(v) => setActiveExpertSession(v)}
              options={sessions.map((s) => ({ value: s.id, label: `${s.reviewCode} — ${s.title}` }))}
            />
          </div>
          {activeSession && (
            <>
              <Badge tone="slate">{SESSION_STATUS_LABEL[activeSession.status]}</Badge>
              <Button variant="danger" onClick={() => { removeExpertSession(activeSession.id); setStatusMsg(`Removed ${activeSession.reviewCode}.`); }}><Trash2 size={13} /> Remove session</Button>
            </>
          )}
        </div>
      )}

      {tab === "import" && (
        <SectionCard title="Import / paste feedback" description="Paste an email, bullet comments, meeting notes or a review document.">
          <FeedbackImportPanel onImported={() => setTab("board")} />
        </SectionCard>
      )}

      {tab === "board" && (
        activeSession ? (
          <div className="overflow-x-auto pb-2">
            <div className="flex min-w-max gap-3">
              {columns.map((col) => (
                <div key={col.status} className="w-60 shrink-0">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">{col.label}</span>
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">{col.items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {col.items.map((i) => (
                      <FeedbackItemCard key={i.id} item={i} actionCount={actionCountFor(i.id)} onOpen={() => setOpenId(i.id)} compact />
                    ))}
                    {col.items.length === 0 && <p className="rounded-lg border border-dashed border-greenhouse-100 px-2 py-3 text-center text-[10px] text-slate-300">Empty</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No feedback imported yet. Use the Import tab.</p>
        )
      )}

      {tab === "actions" && (
        <SectionCard title="Action register" description="Proposed actions from classified feedback. Applying one creates the artifact + a change request.">
          <FeedbackActionRegister actions={scopedActions} items={items} onApply={(id) => setStatusMsg(applyExpertAction(id))} onOpenFeedback={(fid) => setOpenId(fid)} />
          {statusMsg && <p className="mt-2 text-xs text-greenhouse-700">{statusMsg}</p>}
        </SectionCard>
      )}

      {tab === "response" && (
        activeSession ? (
          <SectionCard title={`Response document — ${activeSession.reviewCode}`} description="Auto-generated response-to-review, editable header fields.">
            <ReviewResponseDocument session={activeSession} items={items} actions={actions} revisionCode={revisionCode} project={project} onUpdateSession={(patch) => updateExpertSession(activeSession.id, patch)} />
          </SectionCard>
        ) : (
          <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">Import a review session to generate a response document.</p>
        )
      )}

      {/* Feedback linked to current revision */}
      {revItems.length > 0 && (
        <SectionCard title={`Feedback linked to ${revisionCode}`} description={`${revItems.length} item(s) traced to the current revision`}>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {revItems.map((i) => (
              <FeedbackItemCard key={i.id} item={i} actionCount={actionCountFor(i.id)} onOpen={() => setOpenId(i.id)} />
            ))}
          </div>
        </SectionCard>
      )}

      {/* Exports */}
      <SectionCard title="Exports" description="Deterministic expert-review artifacts.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download("expert_review_summary", "md", exportExpertReviewSummary(sessions, items), "text/markdown")}><Download size={14} /> expert_review_summary.md</Button>
          <Button onClick={() => download("expert_feedback_action_register", "csv", exportActionRegisterCsv(actions, items), "text/csv")}><Download size={14} /> action_register.csv</Button>
          <Button onClick={() => download("unresolved_critical_feedback", "md", exportUnresolvedCriticalFeedback(items, sessions), "text/markdown")}><Download size={14} /> unresolved_critical_feedback.md</Button>
          <Button onClick={() => download("revision_feedback_trace", "md", exportRevisionFeedbackTrace(items, revisions.map((r) => ({ id: r.id, revisionCode: r.revisionCode, name: r.name }))), "text/markdown")}><Download size={14} /> revision_feedback_trace.md</Button>
        </div>
        {statusMsg && <p className="mt-2 text-xs text-greenhouse-700">{statusMsg}</p>}
      </SectionCard>

      {openItem && (
        <FeedbackClassificationPanel
          item={openItem}
          actions={openItemActions}
          onUpdate={(patch) => updateFeedbackItem(openItem.id, patch)}
          onApply={(actionId) => applyExpertAction(actionId)}
          onSetStatus={(status, decision) => updateFeedbackItem(openItem.id, decision !== undefined ? { status, founderDecision: decision } : { status })}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
