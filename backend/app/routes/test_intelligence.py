"""Simulation / Test Intelligence Layer routes.

Project-scoped, audited, hardware-only. Deterministic analysis first; the AI
report is grounded in computed results. Handles missing/dirty data gracefully.
"""

from __future__ import annotations

import hashlib

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, UploadFile

from ..auth import Principal, get_principal
from ..config import get_settings
from ..knowledge import is_allowed_content_type, sanitize_filename
from ..services import get_audit_service, get_project_service
from ..test_intelligence import (
    AnalysisResult,
    AnalysisStatus,
    Anomaly,
    ChartSeries,
    DatasetType,
    ParseStatus,
    ReportRequest,
    SignalAnalysis,
    TestDataset,
    TestIntelligenceReport,
    generate_report,
    get_test_intel_store,
    run_analysis,
)

router = APIRouter()


def _require_project(project_id: str):
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


def _require_dataset(ds_id: str) -> TestDataset:
    ds = get_test_intel_store().get_dataset(ds_id)
    if ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    return ds


def _index_in_knowledge_lake(project_id: str, filename: str, content_type: str, data: bytes, revision: str) -> str:
    try:
        from ..knowledge import (
            KnowledgeArtifact,
            KnowledgeArtifactType,
            content_hash,
            get_knowledge_store,
            ingest_artifact,
            store_raw_artifact,
        )

        store = get_knowledge_store()
        digest = content_hash(data)
        if store.find_by_hash(project_id, digest):
            return store.find_by_hash(project_id, digest).id  # type: ignore[union-attr]
        artifact = KnowledgeArtifact(
            projectId=project_id, artifactType=KnowledgeArtifactType.TEST_REPORT,
            filename=filename, contentType=content_type, hash=digest, revisionId=revision, tags=["test_data"],
        )
        artifact.blobPath = store_raw_artifact(project_id, artifact, data)
        store.add_artifact(artifact)
        ingest_artifact(artifact, data)
        return artifact.id
    except Exception:
        return ""


def _do_analyze(dataset: TestDataset) -> AnalysisResult:
    store = get_test_intel_store()
    dataset.analysisStatus = AnalysisStatus.ANALYZING
    store.add_dataset(dataset)
    try:
        text = store.get_raw(dataset.id)
        result = run_analysis(dataset, text)
        store.set_result(dataset.id, result)
        dataset.rowCount = result.rowCount
        dataset.parseStatus = ParseStatus.PARSED
        dataset.analysisStatus = AnalysisStatus.ANALYZED
        store.add_dataset(dataset)
        return result
    except Exception:
        dataset.analysisStatus = AnalysisStatus.FAILED
        store.add_dataset(dataset)
        return AnalysisResult(datasetId=dataset.id, datasetType=dataset.datasetType, warnings=["Analysis failed."])


@router.post("/test-intel/upload", response_model=TestDataset)
async def upload(
    background: BackgroundTasks,
    file: UploadFile,
    project_id: str = Form(...),
    device_id: str = Form(default=""),
    revision_id: str = Form(default=""),
    dataset_type: str = Form(default=DatasetType.SERIAL_LOG.value),
    principal: Principal = Depends(get_principal),
) -> TestDataset:
    _require_project(project_id)
    settings = get_settings()
    content_type = (file.content_type or "text/plain").split(";")[0].strip().lower()
    if not is_allowed_content_type(content_type):
        raise HTTPException(status_code=415, detail=f"Unsupported content type: {content_type}")
    data = await file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.max_upload_mb} MB limit.")

    try:
        dtype = DatasetType(dataset_type)
    except ValueError:
        dtype = DatasetType.SERIAL_LOG
    digest = hashlib.sha256(data).hexdigest()[:32]
    store = get_test_intel_store()
    existing = store.find_by_hash(project_id, digest)
    if existing is not None:
        return existing

    text = data.decode("utf-8", errors="replace")
    dataset = TestDataset(
        projectId=project_id, deviceId=device_id, revisionId=revision_id, datasetType=dtype,
        filename=sanitize_filename(file.filename or "testdata.txt"), contentType=content_type, hash=digest,
    )
    dataset.artifactId = _index_in_knowledge_lake(project_id, dataset.filename, content_type, data, revision_id)
    store.add_dataset(dataset)
    store.set_raw(dataset.id, text)

    get_audit_service().record(actor=principal.id, action="test_intel.upload", resource_type="test_dataset", resource_id=dataset.id, project_id=project_id, detail={"filename": dataset.filename, "type": dtype.value})
    background.add_task(_do_analyze, dataset)
    return dataset


@router.post("/test-intel/datasets/{ds_id}/analyze", response_model=AnalysisResult)
def analyze(ds_id: str, principal: Principal = Depends(get_principal)) -> AnalysisResult:
    dataset = _require_dataset(ds_id)
    result = _do_analyze(dataset)
    get_audit_service().record(actor=principal.id, action="test_intel.analyze", resource_type="test_dataset", resource_id=ds_id, project_id=dataset.projectId, detail={"signals": len(result.signals), "anomalies": len(result.anomalies)})
    return result


@router.get("/test-intel/datasets", response_model=list[TestDataset])
def list_datasets(project_id: str) -> list[TestDataset]:
    _require_project(project_id)
    return get_test_intel_store().list_datasets(project_id)


@router.get("/test-intel/datasets/{ds_id}", response_model=TestDataset)
def get_dataset(ds_id: str) -> TestDataset:
    return _require_dataset(ds_id)


@router.get("/test-intel/datasets/{ds_id}/analysis", response_model=AnalysisResult)
def get_analysis(ds_id: str) -> AnalysisResult:
    _require_dataset(ds_id)
    result = get_test_intel_store().get_result(ds_id)
    if result is None:
        raise HTTPException(status_code=404, detail="No analysis for this dataset.")
    return result


@router.get("/test-intel/datasets/{ds_id}/signals", response_model=list[SignalAnalysis])
def get_signals(ds_id: str) -> list[SignalAnalysis]:
    _require_dataset(ds_id)
    result = get_test_intel_store().get_result(ds_id)
    return result.signals if result else []


@router.get("/test-intel/datasets/{ds_id}/anomalies", response_model=list[Anomaly])
def get_anomalies(ds_id: str) -> list[Anomaly]:
    _require_dataset(ds_id)
    result = get_test_intel_store().get_result(ds_id)
    return result.anomalies if result else []


@router.get("/test-intel/datasets/{ds_id}/charts", response_model=list[ChartSeries])
def get_charts(ds_id: str) -> list[ChartSeries]:
    _require_dataset(ds_id)
    result = get_test_intel_store().get_result(ds_id)
    return result.charts if result else []


@router.post("/test-intel/datasets/{ds_id}/report", response_model=TestIntelligenceReport)
def make_report(ds_id: str, req: ReportRequest, principal: Principal = Depends(get_principal)) -> TestIntelligenceReport:
    dataset = _require_dataset(ds_id)
    store = get_test_intel_store()
    result = store.get_result(ds_id)
    if result is None:
        result = _do_analyze(dataset)
    report = generate_report(dataset, result, req.projectContext)
    store.set_report(ds_id, report)
    get_audit_service().record(actor=principal.id, action="test_intel.report", resource_type="test_dataset", resource_id=ds_id, project_id=dataset.projectId, detail={"issues": len(report.detectedIssues), "usedLiveModel": report.usedLiveModel})
    return report


@router.get("/test-intel/datasets/{ds_id}/report", response_model=TestIntelligenceReport)
def get_report(ds_id: str) -> TestIntelligenceReport:
    _require_dataset(ds_id)
    report = get_test_intel_store().get_report(ds_id)
    if report is None:
        raise HTTPException(status_code=404, detail="No report generated yet.")
    return report
