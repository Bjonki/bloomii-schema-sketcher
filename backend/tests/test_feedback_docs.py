"""Expert Feedback + Document Intelligence Pipeline tests (offline)."""

from __future__ import annotations

from tests.conftest import make_project

FEEDBACK = (
    "- The antenna keepout is missing on the PCB; this must be fixed before PCB manufacture.\n"
    "- Consider adding a test point on the 3V3 rail. It would be nice to have for bring-up.\n"
    "- Soil probe ADC should use ADC1, not ADC2, because Wi-Fi disables ADC2.\n"
    "- Why is there no strain relief on the soil connector?\n"
    "- FYI: the regulator datasheet recommends a 10uF output capacitor.\n"
)

CONTEXT = {
    "blocks": [{"id": "esp32", "name": "ESP32"}, {"id": "soil_connector", "name": "soil connector"}],
    "nets": [{"id": "net_3v3", "name": "3V3"}],
    "requirements": [{"id": "req1", "code": "REQ-SOIL-001"}],
    "pcbConstraints": [{"id": "pcb1", "title": "antenna keepout"}],
    "tests": [],
    "fmea": [],
}


def _reset():
    import app.feedback_doc.feedback_doc_parser as fp

    fp._store = None


def _paste(client, pid, text=FEEDBACK, role="pcb_designer"):
    return client.post("/feedback-docs/paste", json={"projectId": pid, "text": text, "reviewerName": "Jane", "reviewerRole": role})


def test_paste_parses_and_segments(client):
    _reset()
    pid = make_project(client)["id"]
    res = _paste(client, pid)
    assert res.status_code == 200, res.text
    doc = res.json()
    assert doc["segmentCount"] >= 4
    segs = client.get(f"/feedback-docs/{doc['id']}/segments").json()
    assert any("antenna keepout" in s["text"].lower() for s in segs)


def test_classify_severities_conservative(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _paste(client, pid).json()
    out = client.post(f"/feedback-docs/{doc['id']}/classify", json={"projectContext": CONTEXT}).json()
    # "must be fixed before PCB manufacture" -> critical
    assert out["criticalIssues"]
    assert any("keepout" in c.lower() for c in out["criticalIssues"])
    # "nice to have" test point must NOT be critical.
    seg_texts = {s["text"]: s for s in out["feedbackItems"]}
    tp = next(s for t, s in seg_texts.items() if "test point" in t.lower())
    assert tp["detectedSeverity"] in ("suggestion", "warning", "info")
    # a question is detected
    assert out["openQuestions"]


def test_classify_links_to_graph(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _paste(client, pid).json()
    out = client.post(f"/feedback-docs/{doc['id']}/classify", json={"projectContext": CONTEXT}).json()
    all_links = [lk for s in out["feedbackItems"] for lk in s["suggestedLinks"]]
    names = {lk["targetName"].lower() for lk in all_links}
    assert "soil connector" in names or "3v3" in names


def test_proposed_actions_and_categories(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _paste(client, pid).json()
    out = client.post(f"/feedback-docs/{doc['id']}/classify", json={"projectContext": CONTEXT}).json()
    action_types = {p["actionType"] for p in out["proposedActions"]}
    # antenna keepout / pcb layout -> pcb constraint; test point -> test case
    assert "create_pcb_constraint" in action_types or "create_change_request" in action_types


def test_apply_only_approved(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _paste(client, pid).json()
    client.post(f"/feedback-docs/{doc['id']}/classify", json={"projectContext": CONTEXT})
    segs = client.get(f"/feedback-docs/{doc['id']}/segments").json()
    first = segs[0]["id"]
    res = client.post(f"/feedback-docs/{doc['id']}/apply", json={"segmentIds": [first], "actionIds": []}).json()
    assert res["approvedSegmentCount"] == 1
    assert first in res["combinedFeedbackText"] or res["combinedFeedbackText"]
    # combined text preserves original wording.
    assert segs[0]["text"] in res["combinedFeedbackText"]


def test_content_type_limit(client):
    _reset()
    pid = make_project(client)["id"]
    files = {"file": ("x.exe", b"MZ", "application/x-msdownload")}
    res = client.post("/feedback-docs/upload", files=files, data={"project_id": pid})
    assert res.status_code == 415


def test_audit_records(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _paste(client, pid).json()
    client.post(f"/feedback-docs/{doc['id']}/classify", json={"projectContext": CONTEXT})
    events = client.get(f"/audit/events?project_id={pid}").json()
    actions = {e["action"] for e in events}
    assert "feedback_doc.paste" in actions
    assert "feedback_doc.classify" in actions


def test_dedupe_and_list(client):
    _reset()
    pid = make_project(client)["id"]
    a = _paste(client, pid).json()
    b = _paste(client, pid).json()
    assert a["id"] == b["id"]
    docs = client.get(f"/feedback-docs?project_id={pid}").json()
    assert len(docs) == 1
