"""Agent intent router + /agents/ask tests (offline / deterministic).

Classification is deterministic (no model call). Offline, in-scope answers use
the honest fallback unless requireLiveAi forces an explicit error. Out-of-scope
requests must be scope-guarded with no specialist tools, findings, or proposals.
"""

from __future__ import annotations

from app.agents.intent_router import classify_intent
from app.agents.intent_types import IntentCategory, ResponseMode
from tests.conftest import make_project


# --------------------------------------------------------------- classifier ---
def test_pancake_is_out_of_scope():
    c = classify_intent("Give me a pancake recipe?")
    assert c.intent == IntentCategory.OUT_OF_SCOPE
    assert c.responseMode == ResponseMode.SCOPE_GUARD
    assert c.recommendedAgent is None
    assert c.allowProjectActions is False


def test_pcb_prep_routes_to_hardware_readiness():
    c = classify_intent("Are we ready for PCB prep?")
    assert c.intent in (IntentCategory.HARDWARE_READINESS, IntentCategory.PCB_CONSTRAINTS)
    assert c.recommendedAgent is not None
    assert c.responseMode == ResponseMode.SPECIALIST_REVIEW
    assert c.allowProjectActions is True


def test_soil_probe_adc_uses_retrieval_conversational():
    c = classify_intent("Why does the soil probe need ADC protection?")
    assert c.intent != IntentCategory.OUT_OF_SCOPE
    assert c.requiresRetrieval is True
    assert c.responseMode == ResponseMode.CONVERSATIONAL


def test_remove_light_sensor_routes_to_hardware():
    c = classify_intent("Can we remove the light sensor?")
    assert c.intent != IntentCategory.OUT_OF_SCOPE
    assert c.recommendedAgent is not None


def test_short_vague_message_is_ambiguous():
    c = classify_intent("help")
    assert c.intent == IntentCategory.AMBIGUOUS
    assert c.responseMode == ResponseMode.CLARIFICATION


# ------------------------------------------------------------------ endpoint ---
def test_ask_pancake_is_scope_guarded_no_hardware(client):
    project = make_project(client)
    resp = client.post(
        "/agents/ask",
        json={"projectId": project["id"], "revisionId": "0.1", "message": "Give me a pancake recipe?"},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["scopeGuarded"] is True
    assert body["intent"]["intent"] == "out_of_scope"
    assert body["findings"] == []
    assert body["proposedActions"] == []
    # No hardware blocker text leaked from unrelated project state.
    assert "critical PCB constraint" not in body["answer"]
    # Deterministic guard provenance — honest "no AI call".
    assert body["aiProvenance"]["liveModelCall"] is False
    assert body["aiProvenance"]["provider"] == "unknown"


def test_ask_pcb_prep_returns_relevant_blockers(client):
    project = make_project(client)
    resp = client.post(
        "/agents/ask",
        json={
            "projectId": project["id"],
            "revisionId": "0.1",
            "message": "Are we ready for PCB prep?",
            "projectContext": {"pcbConstraints": {"criticalCount": 4, "missing": []}},
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["scopeGuarded"] is False
    assert body["intent"]["intent"] in ("hardware_readiness", "pcb_constraints")
    assert any("PCB constraint" in f for f in body["findings"])
    assert body["aiProvenance"] is not None


def test_ask_soil_probe_uses_retrieval(client):
    project = make_project(client)
    resp = client.post(
        "/agents/ask",
        json={
            "projectId": project["id"],
            "revisionId": "0.1",
            "message": "Explain why soil probe ADC protection matters.",
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["scopeGuarded"] is False
    # Retrieval was attempted -> retrievalProvenance present (0 sources offline is fine).
    assert body["retrievalProvenance"] is not None


def test_ask_require_live_ai_blocks_fallback(client):
    project = make_project(client)
    resp = client.post(
        "/agents/ask",
        json={
            "projectId": project["id"],
            "revisionId": "0.1",
            "message": "Are we ready for PCB prep?",
            "requireLiveAi": True,
        },
    )
    # Offline + requireLiveAi -> explicit 502, never a silent fallback answer.
    assert resp.status_code == 502, resp.text


def test_ask_out_of_scope_makes_no_proposals(client):
    project = make_project(client)
    resp = client.post(
        "/agents/ask",
        json={"projectId": project["id"], "revisionId": "0.1", "message": "Tell me a joke about cats."},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["scopeGuarded"] is True
    assert body["proposedActions"] == []
    assert body["findings"] == []
