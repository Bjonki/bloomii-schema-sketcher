"""Application configuration.

All settings come from environment variables (12-factor). Secrets are NEVER
hardcoded. In Azure, secrets resolve from Key Vault via Managed Identity; for
local development a `.env` file is loaded. When Azure settings are absent the
backend runs in a degraded, local-first mode with deterministic fallbacks so
the frontend keeps working without any cloud dependency.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed settings loaded from the environment.

    Only the backend ever sees these values. The frontend holds none of them.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- app ---------------------------------------------------------------
    environment: Literal["local", "dev", "staging", "prod"] = "local"
    app_version: str = "1.0.0"
    log_level: str = "INFO"
    # Comma-separated list of allowed CORS origins (the local Vite dev server
    # and the deployed frontend). Never use "*" in production.
    cors_origins: str = "http://localhost:5173,http://localhost:5174"

    # --- identity / auth ---------------------------------------------------
    azure_tenant_id: str | None = None
    azure_client_id: str | None = None
    # Only used for LOCAL dev when Managed Identity is unavailable. In Azure,
    # leave unset and rely on Managed Identity.
    azure_client_secret: str | None = Field(default=None, repr=False)
    # When true, accept a static dev token for local testing (never in prod).
    allow_dev_token: bool = True
    dev_token: str | None = Field(default=None, repr=False)

    # --- key vault ---------------------------------------------------------
    azure_key_vault_url: str | None = None

    # --- storage -----------------------------------------------------------
    azure_storage_account: str | None = None
    azure_storage_container: str = "bloomii-artifacts"

    # --- database ----------------------------------------------------------
    # PostgreSQL connection string. When absent, an in-memory repository is
    # used (local-first). Secrets should come from Key Vault, not source.
    database_url: str | None = Field(default=None, repr=False)

    # --- ai search ---------------------------------------------------------
    azure_ai_search_endpoint: str | None = None
    azure_ai_search_index_prefix: str = "bloomii"

    # --- azure openai / foundry -------------------------------------------
    azure_openai_endpoint: str | None = None
    azure_openai_deployment: str | None = None
    azure_openai_embedding_deployment: str | None = None
    azure_openai_api_version: str = "2024-08-01-preview"

    # --- document intelligence --------------------------------------------
    azure_document_intelligence_endpoint: str | None = None

    # --- messaging ---------------------------------------------------------
    # Service Bus namespace or Storage Queue account for job orchestration.
    azure_service_bus_namespace: str | None = None
    azure_service_bus_queue: str = "bloomii-jobs"
    azure_storage_queue_name: str = "bloomii-jobs"

    # --- signalr (optional live progress) ---------------------------------
    azure_signalr_endpoint: str | None = None

    # --- observability -----------------------------------------------------
    applicationinsights_connection_string: str | None = Field(default=None, repr=False)

    # --- cost controls -----------------------------------------------------
    max_upload_mb: int = 25
    max_tokens_per_request: int = 4000
    max_ingestion_files_per_job: int = 25
    daily_cost_usd_guardrail: float | None = None
    cost_guardrail_warning_only: bool = True
    require_batch_job_confirmation: bool = True
    rag_max_context_chunks: int = 8

    # --- agent orchestrator -----------------------------------------------
    # Optional Azure AI Foundry Agent Service. When configured, the Foundry
    # provider adapter is preferred; otherwise custom orchestration over Azure
    # OpenAI chat completions + RAG + tools is used.
    azure_foundry_project_endpoint: str | None = None
    azure_foundry_agent_id: str | None = None
    agent_max_output_tokens: int = 1200
    agent_max_retrieved_chunks: int = 8
    agent_daily_run_limit: int | None = None
    agent_require_batch_confirmation: bool = True

    @property
    def foundry_configured(self) -> bool:
        return bool(self.azure_foundry_project_endpoint)

    # --- mcp ---------------------------------------------------------------
    # Master gate for MCP tool execution. Even when enabled, each tool must
    # pass its individual policy gate.
    mcp_enabled: bool = True
    mcp_allow_write_tools: bool = False

    # --- derived helpers ---------------------------------------------------
    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def storage_configured(self) -> bool:
        return bool(self.azure_storage_account)

    @property
    def database_configured(self) -> bool:
        return bool(self.database_url)

    @property
    def search_configured(self) -> bool:
        return bool(self.azure_ai_search_endpoint)

    @property
    def openai_configured(self) -> bool:
        return bool(self.azure_openai_endpoint and self.azure_openai_deployment)

    @property
    def document_intelligence_configured(self) -> bool:
        return bool(self.azure_document_intelligence_endpoint)

    @property
    def key_vault_configured(self) -> bool:
        return bool(self.azure_key_vault_url)

    @property
    def messaging_configured(self) -> bool:
        return bool(self.azure_service_bus_namespace or self.azure_storage_account)

    @property
    def signalr_configured(self) -> bool:
        return bool(self.azure_signalr_endpoint)

    @property
    def app_insights_configured(self) -> bool:
        return bool(self.applicationinsights_connection_string)


@lru_cache
def get_settings() -> Settings:
    """Cached settings singleton."""
    return Settings()
