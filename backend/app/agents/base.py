"""Base hardware-intelligence agent.

All agents are grounded: they retrieve project artifacts from AI Search, then
prompt Azure OpenAI with a specialized system prompt. Output is always a review
sketch — never manufacturing sign-off — and strictly hardware-engineering
scoped. Offline, the OpenAI client returns a deterministic fallback.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..azure import get_openai_client
from ..models import AgentRunResult, AgentType, AiProvenance, CloudAIRequest, CloudProject, RagCitation
from ..services import get_rag_service

_SCOPE_GUARD = (
    "Stay strictly within hardware engineering (electronics, sensors, firmware, "
    "PCB, mechanical, test, manufacturing readiness). Do NOT discuss marketing, "
    "pricing, go-to-market or investment. Never declare a design manufacturing-ready."
)


@dataclass
class AgentSpec:
    agent_type: AgentType
    system_prompt: str


class HardwareAgent:
    def __init__(self, spec: AgentSpec) -> None:
        self.spec = spec
        self.rag = get_rag_service()
        self.openai = get_openai_client()

    def run(self, project: CloudProject, req: CloudAIRequest) -> AgentRunResult:
        chunks = self.rag.retrieve(project, req.query or self.spec.agent_type.value)
        citations = [
            RagCitation(
                artifactId=str(c.get("artifactId", "")),
                filename=str(c.get("filename", "unknown")),
                snippet=str(c.get("content", ""))[:280],
                score=float(c.get("@search.score", 0.0)),
            )
            for c in chunks
        ]
        context = "\n\n".join(
            f"[{i + 1}] {c.get('filename', 'doc')}\n{str(c.get('content', ''))[:1000]}"
            for i, c in enumerate(chunks)
        ) or "(no indexed artifacts yet — ingest project artifacts for grounding)"

        system = f"{self.spec.system_prompt}\n\n{_SCOPE_GUARD}"
        user = (
            f"Project: {project.name} (revision {project.revision})\n"
            f"Task focus: {req.query or '(general review)'}\n\n"
            f"Context:\n{context}\n\n"
            "Return a concise summary followed by a bulleted list of specific, "
            "actionable findings prefixed with 'FINDING:'."
        )
        outcome = self.openai.chat_detailed(system, user, require_live=req.requireLiveAi)
        summary, findings = _split_findings(outcome.text)
        return AgentRunResult(
            agentType=self.spec.agent_type,
            summary=summary,
            findings=findings,
            citations=citations,
            aiProvenance=AiProvenance(
                provider="azure_openai" if outcome.live else "fallback",
                deploymentName=outcome.deployment,
                modelName=outcome.model,
                apiVersion=outcome.api_version,
                liveModelCall=outcome.live,
                fallbackUsed=outcome.fallback_used,
                fallbackReason=outcome.fallback_reason,
                requestId=outcome.request_id,
                promptTokens=outcome.prompt_tokens,
                completionTokens=outcome.completion_tokens,
                totalTokens=outcome.total_tokens,
                latencyMs=outcome.latency_ms,
                ragUsed=bool(chunks),
                searchUsed=self.rag.search.configured,
                groundedSourcesCount=len(chunks),
            ),
        )


def _split_findings(text: str) -> tuple[str, list[str]]:
    lines = [ln.strip() for ln in text.splitlines()]
    findings = [ln.split("FINDING:", 1)[1].strip() for ln in lines if "FINDING:" in ln]
    summary_lines = [
        ln for ln in lines if ln and "FINDING:" not in ln and not ln.startswith(("-", "*"))
    ]
    summary = " ".join(summary_lines).strip() or text.strip()[:600]
    if not findings:
        findings = [ln.lstrip("-* ").strip() for ln in lines if ln.startswith(("-", "*"))]
    return summary, findings
