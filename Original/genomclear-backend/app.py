import os
import csv
import uuid
from datetime import datetime
from pathlib import Path
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi import Request
from models import SessionCreate, AnalysisConfig, TelemetryEvent
from engine import CONTROL_DATASETS, execute_genomic_pipeline

app = FastAPI(title="GenomClear UCD Experimental Backend", version="1.0.0")

# Allow requests from local HTML canvas or React frontend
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

# Store telemetry outside the workspace so Live Server never sees the CSV as a
# file-change trigger and keeps reloading the page.
LOG_DIR = Path(os.environ.get("GENOMCLEAR_LOG_DIR", Path.home() / ".genomclear_logs"))
LOG_DIR.mkdir(parents=True, exist_ok=True)
TELEMETRY_CSV = LOG_DIR / "experiment_telemetry.csv"

# Initialize CSV header if not present
if not TELEMETRY_CSV.exists():
    with open(TELEMETRY_CSV, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "timestamp", "session_id", "participant_id", "condition",
            "step_name", "event_type", "elapsed_ms", "details"
        ])

SESSIONS = {}


@app.get("/")
def render_platform(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="ucd_genomic_platform_baseline.html",
        context={"title": "GenomClear Console"},
    )


@app.post("/api/session/start")
def start_session(payload: SessionCreate):
    """Creates an anonymised participant session under a unique ID[cite: 1]."""
    session_id = str(uuid.uuid4())[:8]
    SESSIONS[session_id] = {
        "session_id": session_id,
        "participant_id": payload.participant_id,
        "cohort": payload.cohort,
        "condition": payload.condition,
        "started_at": datetime.utcnow().isoformat(),
        "guardrail_warnings": 0,
        "committed_errors": 0
    }
    return SESSIONS[session_id]

@app.get("/api/datasets")
def list_datasets():
    """Returns standardized, anonymised control datasets[cite: 1]."""
    return list(CONTROL_DATASETS.values())

@app.post("/api/upload/validate")
async def validate_upload(file: UploadFile = File(...)):
    """Step 1 UCD Guardrail: Validates genomic file extensions before processing."""
    allowed_ext = (".fastq", ".fq", ".bam", ".vcf", ".vcf.gz", ".fastq.gz")
    if not file.filename.lower().endswith(allowed_ext):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{file.filename}'. Please upload FASTQ, BAM, or VCF."
        )
    return {
        "dataset_id": f"ds_custom_{uuid.uuid4().hex[:6]}",
        "filename": file.filename,
        "status": "validated",
        "reference_genome": "GRCh38"
    }

@app.post("/api/analysis/run")
def run_analysis(config: AnalysisConfig):
    """Steps 3–5: Executes the identical genomic pipeline and logs accuracy/errors[cite: 1]."""
    if config.session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    session = SESSIONS[config.session_id]
    
    # Track configuration errors if participant bypassed UCD clinical guardrails[cite: 1]
    if config.min_read_depth < 10 or config.min_base_quality < 20:
        session["committed_errors"] += 1

    result = execute_genomic_pipeline(config.model_dump())
    return {
        "session_summary": session,
        "analysis_result": result
    }

@app.post("/api/telemetry")
def log_telemetry(event: TelemetryEvent):
    """Records task completion time, guardrail triggers, and errors for ANOVA/Friedman analysis[cite: 1]."""
    if event.session_id in SESSIONS:
        if event.event_type == "guardrail_triggered":
            SESSIONS[event.session_id]["guardrail_warnings"] += 1
        elif event.event_type == "config_error":
            SESSIONS[event.session_id]["committed_errors"] += 1

    with open(TELEMETRY_CSV, mode="a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            datetime.utcnow().isoformat(),
            event.session_id,
            event.participant_id,
            event.condition,
            event.step_name,
            event.event_type,
            event.elapsed_ms,
            str(event.details)
        ])
    return {"logged": True}