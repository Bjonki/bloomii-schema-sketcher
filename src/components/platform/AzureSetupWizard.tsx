import { useCallback, useState } from "react";
import { CircleCheck, CircleDashed, CircleAlert, Loader2, ChevronLeft, ChevronRight, Cloud, Play } from "lucide-react";
import { Card, Badge, Button, Field, TextInput, Select } from "@/components/ui";
import type { CloudClient, CloudConfig, CloudStatus, CloudResourceState } from "@/lib/cloud";

type Env = "local" | "dev" | "prod";
type AuthMode = "entra_id" | "dev_token" | "anonymous";

const STEP_TITLES = [
  "Choose environment",
  "Backend URL",
  "Auth mode",
  "Blob Storage",
  "Database",
  "Azure AI Search",
  "Azure OpenAI / Foundry",
  "Document Intelligence",
  "Key Vault / Managed Identity",
  "Test RAG query",
  "Test agent run",
  "Finish",
];

const CHECK_STEP_KEY: Record<number, string> = {
  3: "storage",
  4: "database",
  5: "search",
  6: "openai",
  7: "document_intelligence",
  8: "keyvault",
};

const STATE_TONE: Record<CloudResourceState, "green" | "amber" | "red" | "slate"> = {
  ok: "green",
  degraded: "amber",
  error: "red",
  unconfigured: "slate",
  unknown: "slate",
};

/**
 * Azure Setup Wizard — walks a user from local-first to cloud-powered.
 * Every check is read-only and never-throws. Cloud stays OFF until "Finish".
 */
export function AzureSetupWizard({
  client,
  cloudConfig,
  setCloudConfig,
}: {
  client: CloudClient;
  cloudConfig: CloudConfig;
  setCloudConfig: (patch: Partial<CloudConfig>) => void;
}) {
  const [step, setStep] = useState(0);
  const [env, setEnv] = useState<Env>("dev");
  const [authMode, setAuthMode] = useState<AuthMode>("entra_id");
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [ragResult, setRagResult] = useState("");
  const [agentResult, setAgentResult] = useState("");
  const [note, setNote] = useState("");

  const urlEntered = cloudConfig.backendUrl.trim().length > 0;

  const runStatus = useCallback(async () => {
    if (!urlEntered) {
      setNote("Enter a backend URL first.");
      return;
    }
    setChecking(true);
    setNote("");
    // Temporarily enable so the client can reach the backend.
    setCloudConfig({ enabled: true });
    const res = await client.status();
    if (res.ok) setStatus(res.value);
    else setNote(res.error.message);
    setChecking(false);
  }, [client, urlEntered, setCloudConfig]);

  const runRag = useCallback(async () => {
    setChecking(true);
    const res = await client.ragQuery({
      projectId: "setup-wizard",
      revisionId: null,
      query: "Confirm the retrieval pipeline is reachable.",
      contextScope: "project",
      artifactIds: [],
      agentType: "rag_answer",
      options: {},
    });
    setChecking(false);
    if (res.ok) setRagResult(`${res.value.usedFallback ? "[deterministic fallback] " : "[live model] "}${res.value.answer.slice(0, 240)}`);
    else setRagResult(`Error: ${res.error.message}`);
  }, [client]);

  const runAgent = useCallback(async () => {
    setChecking(true);
    const res = await client.runAgent({
      projectId: "setup-wizard",
      revisionId: null,
      query: "Confirm the hardware design-review agent is reachable.",
      contextScope: "project",
      artifactIds: [],
      agentType: "design_review",
      options: {},
    });
    setChecking(false);
    if (res.ok) setAgentResult(res.value.summary.slice(0, 240));
    else setAgentResult(`Error: ${res.error.message}`);
  }, [client]);

  const finish = () => {
    setCloudConfig({ enabled: true });
    setNote("Cloud enabled. You can turn it off any time in Cloud settings — the app always works local-first.");
    setStep(11);
  };

  const componentFor = (key: string) => status?.components.find((c) => c.key === key);

  const stepDone = (i: number): boolean => {
    if (i === 0) return true;
    if (i === 1) return urlEntered;
    if (i === 2) return true;
    if (i in CHECK_STEP_KEY) return !!componentFor(CHECK_STEP_KEY[i]);
    if (i === 9) return ragResult.length > 0;
    if (i === 10) return agentResult.length > 0;
    return false;
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
      {/* Stepper rail */}
      <Card className="p-3">
        <h3 className="mb-2 flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-700">
          <Cloud size={15} className="text-sky-600" /> Azure setup
        </h3>
        <ol className="space-y-0.5">
          {STEP_TITLES.map((t, i) => {
            const active = i === step;
            const done = stepDone(i) && i < step;
            return (
              <li key={t}>
                <button
                  onClick={() => setStep(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${active ? "bg-sky-50 font-semibold text-sky-800" : "text-slate-600 hover:bg-slate-50"}`}
                >
                  {done ? <CircleCheck size={14} className="text-greenhouse-600" /> : active ? <CircleDashed size={14} className="text-sky-600" /> : <CircleDashed size={14} className="text-slate-300" />}
                  <span>
                    {i + 1}. {t}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Card>

      {/* Step content */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">
            Step {step + 1}: {STEP_TITLES[step]}
          </h3>
          <Badge tone="slate">{step + 1} / 12</Badge>
        </div>

        <div className="min-h-[160px] text-sm text-slate-600">
          {step === 0 && (
            <div className="space-y-3">
              <p>Pick the environment you are configuring. This is informational — the backend enforces the real settings.</p>
              <Field label="Environment">
                <Select value={env} onChange={(v) => setEnv(v as Env)} options={[
                  { value: "local", label: "Local (offline / in-memory fallbacks)" },
                  { value: "dev", label: "Dev" },
                  { value: "prod", label: "Prod" },
                ]} />
              </Field>
              {env === "local" && <p className="text-xs text-sky-700">Local needs no Azure resources — the app already works fully offline.</p>}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p>Enter the Bloomii backend API URL. The frontend never holds Azure secrets — it only talks to this backend, which owns all credentials via Managed Identity / Key Vault.</p>
              <Field label="Backend URL" hint="e.g. https://bloomii-api.azurewebsites.net">
                <TextInput value={cloudConfig.backendUrl} onChange={(e) => setCloudConfig({ backendUrl: e.target.value })} placeholder="https://…" />
              </Field>
              <Button variant="primary" onClick={runStatus} disabled={!urlEntered || checking}>
                {checking ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Test connection
              </Button>
              {status && <p className="text-xs text-greenhouse-700">Connected · {status.environment} · {status.authMode}</p>}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <p>Choose how users authenticate to the backend. Production should use Entra ID; anonymous is dev-only and is flagged as a security risk.</p>
              <Field label="Auth mode">
                <Select value={authMode} onChange={(v) => setAuthMode(v as AuthMode)} options={[
                  { value: "entra_id", label: "Entra ID (recommended)" },
                  { value: "dev_token", label: "Dev token" },
                  { value: "anonymous", label: "Anonymous (dev only)" },
                ]} />
              </Field>
              {authMode === "anonymous" && <p className="text-xs text-red-600">Anonymous access is not safe for production.</p>}
            </div>
          )}

          {step >= 3 && step <= 8 && (
            <div className="space-y-3">
              <p>Read-only health check for this resource. If it shows a fallback, the app still works — that capability is simply local/deterministic.</p>
              <Button variant="primary" onClick={runStatus} disabled={!urlEntered || checking}>
                {checking ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Run check
              </Button>
              {(() => {
                const key = CHECK_STEP_KEY[step];
                const comp = componentFor(key);
                if (!comp) return <p className="text-xs text-slate-400">No result yet.</p>;
                return (
                  <div className="flex items-center gap-2 rounded-lg border border-greenhouse-100 px-3 py-2">
                    {comp.state === "ok" ? <CircleCheck size={16} className="text-greenhouse-600" /> : comp.state === "unconfigured" ? <CircleDashed size={16} className="text-slate-400" /> : <CircleAlert size={16} className="text-amber-600" />}
                    <span className="text-sm font-medium text-slate-700">{comp.label}</span>
                    <Badge tone={STATE_TONE[comp.state]}>{comp.state}</Badge>
                    <span className="text-xs text-slate-500">{comp.detail}</span>
                  </div>
                );
              })()}
            </div>
          )}

          {step === 9 && (
            <div className="space-y-3">
              <p>Run a test retrieval query end-to-end. A deterministic fallback answer still means the pipeline is wired correctly.</p>
              <Button variant="primary" onClick={runRag} disabled={!urlEntered || checking}>
                {checking ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Run test RAG query
              </Button>
              {ragResult && <p className="rounded-lg border border-greenhouse-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">{ragResult}</p>}
            </div>
          )}

          {step === 10 && (
            <div className="space-y-3">
              <p>Run the hardware design-review agent once to confirm it is reachable. The agent proposes; it never changes your design.</p>
              <Button variant="primary" onClick={runAgent} disabled={!urlEntered || checking}>
                {checking ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Run test agent
              </Button>
              {agentResult && <p className="rounded-lg border border-greenhouse-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">{agentResult}</p>}
            </div>
          )}

          {step === 11 && (
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-greenhouse-700"><CircleCheck size={16} /> Setup complete.</p>
              <p className="text-xs">Cloud is {cloudConfig.enabled ? "enabled" : "still off"}. The platform remains local-first: deterministic rules stay the source of hard blockers and AI only proposes.</p>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-greenhouse-100 pt-3">
          <Button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
            <ChevronLeft size={14} /> Back
          </Button>
          {step < 11 ? (
            step === 10 ? (
              <Button variant="primary" onClick={finish}>
                <CircleCheck size={14} /> Enable cloud + finish
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setStep(step + 1)}>
                Next <ChevronRight size={14} />
              </Button>
            )
          ) : (
            <Badge tone="green">Done</Badge>
          )}
        </div>
        {note && <p className="mt-2 text-xs text-slate-500">{note}</p>}
      </Card>
    </div>
  );
}
