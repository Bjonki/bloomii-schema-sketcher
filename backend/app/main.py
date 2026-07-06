"""Bloomii cloud backbone — FastAPI application entrypoint.

Wires the hardware-intelligence API: project sync, artifact storage, ingestion,
RAG, agents, MCP (policy-gated) and audit. Optional Application Insights
instrumentation. CORS is restricted to configured origins. The service runs
fully local-first when Azure is unconfigured.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routes import agents, ai, ai_reasoning, audit, datasheets, feedback_docs, health, jobs, knowledge, mcp, projects, test_intelligence


def _configure_observability(app: FastAPI) -> None:
    settings = get_settings()
    logging.basicConfig(level=getattr(logging, settings.log_level.upper(), logging.INFO))
    if not settings.app_insights_configured:
        return
    try:
        from azure.monitor.opentelemetry import configure_azure_monitor  # type: ignore

        configure_azure_monitor(connection_string=settings.applicationinsights_connection_string)
        try:
            from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor  # type: ignore

            FastAPIInstrumentor.instrument_app(app)
        except ImportError:
            pass
        logging.getLogger("bloomii").info("Application Insights enabled.")
    except ImportError:
        logging.getLogger("bloomii").warning(
            "APPLICATIONINSIGHTS_CONNECTION_STRING set but azure-monitor-opentelemetry not installed."
        )


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Bloomii Cloud Backbone",
        description="Hardware-intelligence backend for the Bloomii Schematic Sketcher. Hardware engineering scope only.",
        version=settings.app_version,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.include_router(health.router, tags=["health"])
    app.include_router(projects.router, tags=["projects"])
    app.include_router(jobs.router, tags=["jobs"])
    app.include_router(ai.router, tags=["ai"])
    app.include_router(knowledge.router, tags=["knowledge"])
    app.include_router(datasheets.router, tags=["datasheets"])
    app.include_router(feedback_docs.router, tags=["feedback_docs"])
    app.include_router(ai_reasoning.router, tags=["ai_reasoning"])
    app.include_router(test_intelligence.router, tags=["test_intelligence"])
    app.include_router(agents.router, tags=["agents"])
    app.include_router(mcp.router, tags=["mcp"])
    app.include_router(audit.router, tags=["audit"])

    _configure_observability(app)
    return app


app = create_app()
