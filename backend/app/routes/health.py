"""Health + cloud status routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from ..azure import (
    get_blob_store,
    get_database,
    get_document_intelligence,
    get_job_queue,
    get_key_vault,
    get_openai_client,
    get_search_index,
)
from ..auth import current_auth_mode, get_principal, Principal
from ..config import Settings, get_settings
from ..models import (
    CloudComponentStatus,
    CloudHealth,
    CloudStatus,
    CostGuardrail,
    ResourceState,
)

router = APIRouter()


@router.get("/health", response_model=CloudHealth)
def health(settings: Settings = Depends(get_settings)) -> CloudHealth:
    return CloudHealth(status="ok", version=settings.app_version)


def _state(configured: bool) -> ResourceState:
    return ResourceState.OK if configured else ResourceState.UNCONFIGURED


@router.get("/cloud/status", response_model=CloudStatus)
def cloud_status(
    settings: Settings = Depends(get_settings),
    principal: Principal = Depends(get_principal),
) -> CloudStatus:
    db = get_database()
    components = [
        CloudComponentStatus(
            key="storage",
            label="Blob Storage (artifacts)",
            state=_state(get_blob_store().configured),
            detail=settings.azure_storage_container if settings.storage_configured else "local fallback",
        ),
        CloudComponentStatus(
            key="database",
            label="PostgreSQL (project data)",
            state=ResourceState.OK if db.configured and db.healthy() else _state(db.configured),
            detail="configured" if db.configured else "in-memory fallback",
        ),
        CloudComponentStatus(
            key="search",
            label="AI Search (retrieval)",
            state=_state(get_search_index().configured),
            detail=settings.azure_ai_search_index_prefix,
        ),
        CloudComponentStatus(
            key="openai",
            label="Azure OpenAI / Foundry",
            state=_state(get_openai_client().configured),
            detail=settings.azure_openai_deployment or "deterministic fallback",
        ),
        CloudComponentStatus(
            key="document_intelligence",
            label="Document Intelligence",
            state=_state(get_document_intelligence().configured),
            detail="PDF/datasheet parsing" if settings.document_intelligence_configured else "text fallback",
        ),
        CloudComponentStatus(
            key="keyvault",
            label="Key Vault (secrets)",
            state=_state(get_key_vault().configured),
            detail="managed identity" if settings.key_vault_configured else "env fallback",
        ),
        CloudComponentStatus(
            key="queue",
            label="Job queue",
            state=_state(get_job_queue().configured),
            detail=get_job_queue().transport,
        ),
        CloudComponentStatus(
            key="signalr",
            label="SignalR (live progress)",
            state=_state(settings.signalr_configured),
            detail="optional",
        ),
        CloudComponentStatus(
            key="appinsights",
            label="Application Insights",
            state=_state(settings.app_insights_configured),
            detail="observability",
        ),
        CloudComponentStatus(
            key="mcp",
            label="MCP gateway",
            state=ResourceState.OK if settings.mcp_enabled else ResourceState.UNCONFIGURED,
            detail="policy-gated" + ("" if settings.mcp_allow_write_tools else " · read-only"),
        ),
    ]

    degraded = any(c.state in (ResourceState.ERROR, ResourceState.DEGRADED) for c in components)
    return CloudStatus(
        backend=ResourceState.DEGRADED if degraded else ResourceState.OK,
        environment=settings.environment,
        version=settings.app_version,
        authMode=current_auth_mode(settings),
        signedInUser=principal.display_name if principal.auth_mode != "anonymous" else None,
        components=components,
        costGuardrail=CostGuardrail(
            enabled=settings.daily_cost_usd_guardrail is not None,
            dailyUsdLimit=settings.daily_cost_usd_guardrail,
            warningOnly=settings.cost_guardrail_warning_only,
        ),
    )
