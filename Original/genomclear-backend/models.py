from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime

class SessionCreate(BaseModel):
    participant_id: str = Field(..., example="P01")
    cohort: str = Field(..., example="Novice")  # Novice, Intermediate, Expert
    condition: str = Field(default="UCD_B")     # Baseline_A, UCD_B, AI_C

class AnalysisConfig(BaseModel):
    session_id: str
    dataset_id: str
    tool_id: str = Field(..., example="variant_calling_bcftools")
    min_read_depth: int = Field(default=20, ge=1)
    min_base_quality: int = Field(default=30, ge=0)
    ploidy: int = Field(default=2)
    min_mapping_quality: int = Field(default=20)
    threads: int = Field(default=4)

class TelemetryEvent(BaseModel):
    session_id: str
    participant_id: str
    condition: str
    step_name: str
    event_type: str  # e.g., "guardrail_triggered", "config_error", "step_completed"
    details: Dict[str, Any] = {}
    elapsed_ms: int