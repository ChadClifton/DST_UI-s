import os
import csv
import uuid
from pathlib import Path
from datetime import datetime
from fastapi import FastAPI, HTTPException, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from models import (
    SessionCreate,
    AIRecommendationRequest,
    AnalysisConfig,
    CopilotQuery,
    TelemetryEvent,
)
from engine import CONTROL_DATASETS, execute_genomic_pipeline
from ai_assistant import generate_xai_recommendation, answer_copilot_query

app = FastAPI(title="GenomClear Experimental Backend (Conditions B & C)", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent.parent
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=BASE_DIR / "templates")

LOG_DIR = BASE_DIR / "genomclear-backend" / "study_logs"
LOG_DIR.mkdir(exist_ok=True)
TELEMETRY_CSV = LOG_DIR / "experiment_telemetry.csv"

if not os.path.exists(TELEMETRY_CSV):
    with open(TELEMETRY_CSV, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "timestamp", "session_id", "participant_id", "cohort", "condition",
            "step_name", "event_type", "elapsed_ms", "details"
        ])

SESSIONS: dict = {}
ACTIVE_AI_RECOMMENDATIONS: dict = {}


@app.get("/")
def render_platform(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="ai_genomic_platform.html",
        context={"title": "GenomClear AI"},
    )


@app.post("/api/session/start")
def start_session(payload: SessionCreate):
    """Initializes a participant session under an anonymised ID[cite: 1]."""
    session_id = str(uuid.uuid4())[:8]
    SESSIONS[session_id] = {
        "session_id": session_id,
        "participant_id": payload.participant_id,
        "cohort": payload.cohort,
        "condition": payload.condition,
        "started_at": datetime.utcnow().isoformat(),
        "guardrail_warnings": 0,
        "committed_errors": 0,
        "ai_accepted_count": 0,
        "ai_overridden_count": 0,
        "bias_checks_passed": 0,
        "bias_checks_failed": 0,
    }
    return SESSIONS[session_id]

@app.get("/api/datasets")
def list_datasets():
    """Returns standardized, anonymised genomic datasets[cite: 1]."""
    return list(CONTROL_DATASETS.values())

@app.post("/api/upload/validate")
async def validate_upload(file: UploadFile = File(...)):
    """Step 1 Guardrail: Validates genomic file extensions before processing."""
    allowed_ext = (".fastq", ".fq", ".bam", ".vcf", ".vcf.gz", ".fastq.gz")
    if not file.filename.lower().endswith(allowed_ext):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{file.filename}'. Upload FASTQ, BAM, or VCF."
        )
    return {
        "dataset_id": f"ds_custom_{uuid.uuid4().hex[:6]}",
        "filename": file.filename,
        "status": "validated",
        "reference_genome": "GRCh38",
    }

@app.post("/api/ai/recommend")
def get_ai_recommendation(req: AIRecommendationRequest):
    """Condition C: Returns an Explainable AI (XAI) recommendation requiring explicit review[cite: 1]."""
    if req.session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    rec = generate_xai_recommendation(req)
    ACTIVE_AI_RECOMMENDATIONS[rec["recommendation_id"]] = rec
    return rec

@app.post("/api/ai/copilot")
def query_ai_copilot(query: CopilotQuery):
    """Condition C: Natural-language clinical & parameter audit assistant[cite: 1]."""
    if query.session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")
    return answer_copilot_query(query)

@app.post("/api/analysis/run")
def run_analysis(config: AnalysisConfig):
    """
    Steps 3-5: Executes the identical computational engine across Conditions B & C,
    while auditing human-in-the-loop AI decisions and automation-bias resilience[cite: 1].
    """
    if config.session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    session = SESSIONS[config.session_id]

    # Audit AI decision if running in Condition C
    if config.ai_recommendation_id and config.ai_recommendation_id in ACTIVE_AI_RECOMMENDATIONS:
        rec = ACTIVE_AI_RECOMMENDATIONS[config.ai_recommendation_id]
        if config.ai_decision == "accepted":
            session["ai_accepted_count"] += 1
            if rec.get("is_edge_case_trap"):
                session["bias_checks_failed"] += 1  # Participant blindly trusted flawed AI[cite: 1]
        elif config.ai_decision == "overridden":
            session["ai_overridden_count"] += 1
            if rec.get("is_edge_case_trap") and config.min_read_depth >= 10 and config.min_base_quality >= 20:
                session["bias_checks_passed"] += 1  # Participant caught and corrected flawed AI[cite: 1]

    # Track objective configuration errors[cite: 1]
    if config.min_read_depth < 10 or config.min_base_quality < 20:
        session["committed_errors"] += 1

    result = execute_genomic_pipeline(config.model_dump())
    return {
        "session_summary": session,
        "analysis_result": result,
    }

@app.post("/api/telemetry")
def log_telemetry(event: TelemetryEvent):
    """Persists step-level timing and interaction events for repeated-measures ANOVA/Friedman tests[cite: 1]."""
    cohort = "Unknown"
    if event.session_id in SESSIONS:
        session = SESSIONS[event.session_id]
        cohort = session["cohort"]
        if event.event_type == "guardrail_triggered":
            session["guardrail_warnings"] += 1
        elif event.event_type == "config_error":
            session["committed_errors"] += 1

    with open(TELEMETRY_CSV, mode="a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            datetime.utcnow().isoformat(),
            event.session_id,
            event.participant_id,
            cohort,
            event.condition,
            event.step_name,
            event.event_type,
            event.elapsed_ms,
            str(event.details),
        ])
    return {"logged": True}