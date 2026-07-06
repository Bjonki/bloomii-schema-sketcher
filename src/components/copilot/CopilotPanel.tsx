import { useCallback, useMemo, useRef, useState, useEffect } from "react";
import { Sparkles, RotateCcw, ClipboardCheck } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { validateProject } from "@/lib/validation";
import {
  PROMPT_BUTTONS,
  INTENT_LABEL,
  gatherCopilotFindings,
  mockLlmCopilotProvider,
  ruleBasedCopilotProvider,
  type CopilotIntent,
  type CopilotMessage as Message,
  type CopilotProvider,
} from "@/lib/copilot";
import { genId, nowIso } from "@/data/ids";
import { PanelHeader, Select } from "@/components/ui";
import { CopilotMessage } from "./CopilotMessage";

const PROVIDERS: Record<string, CopilotProvider> = {
  "rule-based": ruleBasedCopilotProvider,
  "mock-llm": mockLlmCopilotProvider,
};

export function CopilotPanel() {
  const project = useProjectStore((s) => s.project);
  const messages = useProjectStore((s) => s.copilotMessages);
  const addCopilotMessage = useProjectStore((s) => s.addCopilotMessage);
  const resetCopilot = useProjectStore((s) => s.resetCopilot);
  const setCopilotFindings = useProjectStore((s) => s.setCopilotFindings);
  const pendingIntent = useProjectStore((s) => s.pendingCopilotIntent);
  const consumeCopilotIntent = useProjectStore((s) => s.consumeCopilotIntent);
  const componentLibrary = useProjectStore((s) => s.componentLibrary);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const firmwareConfig = useProjectStore((s) => s.firmwareConfig);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const testPlan = useProjectStore((s) => s.testPlan);
  const pilotPack = useProjectStore((s) => s.pilotPack);

  const [providerKey, setProviderKey] = useState("rule-based");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const validation = useMemo(() => validateProject(project), [project]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const run = useCallback(
    async (intent: CopilotIntent, label: string) => {
      setBusy(true);
      const user: Message = { id: genId("msg"), role: "user", createdAt: nowIso(), intent, content: label, relatedBlockIds: [], relatedNetIds: [], actions: [] };
      addCopilotMessage(user);
      try {
        const res = await PROVIDERS[providerKey].generateResponse({ intent, project, validation, componentLibrary, componentMappings, pcbConstraints, firmwareConfig, telemetryContract, testPlan, pilotPack });
        addCopilotMessage({ id: genId("msg"), role: "assistant", createdAt: nowIso(), intent: res.intent, content: res.content, relatedBlockIds: res.relatedBlockIds, relatedNetIds: res.relatedNetIds, actions: res.actions });
      } finally {
        setBusy(false);
      }
    },
    [providerKey, project, validation, addCopilotMessage, componentLibrary, componentMappings, pcbConstraints, firmwareConfig, telemetryContract, testPlan, pilotPack],
  );

  // Run an intent requested from elsewhere (e.g. "Ask Copilot about this block").
  useEffect(() => {
    if (!pendingIntent) return;
    const intent = consumeCopilotIntent();
    if (intent) void run(intent, INTENT_LABEL[intent]);
  }, [pendingIntent, consumeCopilotIntent, run]);

  const addFindings = () => {
    setCopilotFindings(gatherCopilotFindings(project, validation));
    addCopilotMessage({
      id: genId("msg"),
      role: "system",
      createdAt: nowIso(),
      intent: "critique",
      content: "Saved the current critique + scope findings to the Review Pack. They'll appear in the Markdown export.",
      relatedBlockIds: [],
      relatedNetIds: [],
      actions: [],
    });
  };

  return (
    <div className="flex h-[calc(100vh-9.5rem)] flex-col">
      <PanelHeader
        title="Hardware Copilot"
        description="A deterministic, offline hardware advisor. Strict on MVP scope, greenhouse reliability, and expert-review readiness."
        actions={
          <div className="flex items-center gap-2">
            <Select
              value={providerKey}
              onChange={setProviderKey}
              className="w-auto"
              options={[
                { value: "rule-based", label: "Provider: Rule-based" },
                { value: "mock-llm", label: "Provider: Mock LLM" },
              ]}
            />
            <button onClick={addFindings} className="inline-flex items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50">
              <ClipboardCheck size={14} /> Add findings to Review Pack
            </button>
            <button onClick={resetCopilot} className="inline-flex items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-greenhouse-50">
              <RotateCcw size={14} /> Reset chat
            </button>
          </div>
        }
      />

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto rounded-xl border border-greenhouse-100 bg-greenhouse-50/30 p-4">
        {messages.map((m) => (
          <CopilotMessage key={m.id} message={m} />
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Sparkles size={14} className="animate-pulse" /> Copilot is thinking…
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {PROMPT_BUTTONS.map((b) => (
          <button
            key={b.intent}
            onClick={() => run(b.intent, b.label)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-xs font-medium text-greenhouse-700 transition-colors hover:border-greenhouse-300 hover:bg-greenhouse-50 disabled:opacity-50"
          >
            <Sparkles size={12} /> {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}
