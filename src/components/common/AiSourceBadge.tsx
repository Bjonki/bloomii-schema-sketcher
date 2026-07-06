/**
 * AiSourceBadge — permanent, visible AI provenance for every AI answer.
 *
 * Shows whether an answer came from a live Azure model, a grounded RAG call,
 * the local rule-based Copilot, or a deterministic fallback — so the app can
 * never silently present fallback/mock output as real AI.
 */

import type { AiProvenance } from "@/lib/cloud";

const PROVIDER_LABEL: Record<string, string> = {
  azure_openai: "Azure OpenAI",
  azure_openai_rag: "Azure OpenAI + RAG",
  azure_foundry: "Azure AI Foundry",
  local_rule_based: "Local rule-based",
  fallback: "Deterministic fallback",
  mock: "Mock / stub",
  unknown: "No AI call",
};

/** Provenance record for the in-app deterministic Copilot (never hits a model). */
export function localRuleBasedProvenance(): AiProvenance {
  return {
    provider: "local_rule_based",
    deploymentName: null,
    modelName: null,
    apiVersion: null,
    liveModelCall: false,
    fallbackUsed: false,
    fallbackReason: null,
    requestId: null,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    latencyMs: 0,
    ragUsed: false,
    searchUsed: false,
    groundedSourcesCount: 0,
    auditEventId: null,
    createdAt: new Date().toISOString(),
  };
}

type Tone = "live" | "fallback" | "local" | "none";

function toneOf(p: AiProvenance): Tone {
  if (p.liveModelCall) return "live";
  if (p.fallbackUsed) return "fallback";
  if (p.provider === "local_rule_based" || p.provider === "mock") return "local";
  return "none";
}

const TONE_STYLES: Record<Tone, string> = {
  live: "bg-emerald-50 text-emerald-800 border-emerald-300",
  fallback: "bg-amber-50 text-amber-900 border-amber-400",
  local: "bg-slate-100 text-slate-700 border-slate-300",
  none: "bg-slate-50 text-slate-500 border-slate-200",
};

const TONE_LABEL: Record<Tone, string> = {
  live: "LIVE AI",
  fallback: "FALLBACK — not live AI",
  local: "LOCAL — no model",
  none: "NO AI CALL",
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd className="break-all">{value}</dd>
    </>
  );
}

export function AiSourceBadge({
  provenance,
  className = "",
}: {
  provenance?: AiProvenance | null;
  className?: string;
}) {
  if (!provenance) return null;
  const p = provenance;
  const tone = toneOf(p);
  const meta = [
    p.totalTokens > 0 ? `${p.totalTokens} tok` : null,
    p.latencyMs > 0 ? `${p.latencyMs} ms` : null,
    p.groundedSourcesCount > 0 ? `${p.groundedSourcesCount} src` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <details className={`inline-block rounded-md border ${TONE_STYLES[tone]} ${className}`}>
      <summary className="cursor-pointer select-none px-2 py-1 text-xs font-semibold">
        AI Source: {TONE_LABEL[tone]} · {PROVIDER_LABEL[p.provider] ?? p.provider}
        {meta ? ` · ${meta}` : ""}
      </summary>
      <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-0.5 px-3 pb-2 pt-1 font-mono text-[11px]">
        <Row label="provider" value={p.provider} />
        <Row label="liveModelCall" value={String(p.liveModelCall)} />
        <Row label="fallbackUsed" value={String(p.fallbackUsed)} />
        {p.fallbackReason ? <Row label="fallbackReason" value={p.fallbackReason} /> : null}
        {p.modelName ? <Row label="model" value={p.modelName} /> : null}
        {p.deploymentName ? <Row label="deployment" value={p.deploymentName} /> : null}
        {p.apiVersion ? <Row label="apiVersion" value={p.apiVersion} /> : null}
        <Row label="tokens" value={`${p.promptTokens}p / ${p.completionTokens}c / ${p.totalTokens}t`} />
        <Row label="latencyMs" value={p.latencyMs} />
        <Row label="rag / search" value={`${p.ragUsed} / ${p.searchUsed} · ${p.groundedSourcesCount} sources`} />
        {p.requestId ? <Row label="requestId" value={p.requestId} /> : null}
        {p.auditEventId ? <Row label="auditEventId" value={p.auditEventId} /> : null}
      </dl>
    </details>
  );
}
