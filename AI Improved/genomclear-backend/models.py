from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class SessionCreate(BaseModel):
    participant_id: str = Field(..., example="P01")
    cohort: str = Field(..., example="Novice")  # Novice, Intermediate, Expert
    condition: str = Field(default="AI_C")      # Baseline_A, UCD_B, AI_C

class AIRecommendationRequest(BaseModel):
    session_id: str
    dataset_id: str
    cohort: str = Field(default="Novice")
    inject_bias_edge_case: bool = Field(
        default=False,
        description="Simulates a flawed sub-clinical AI suggestion to test automation bias."
    )

class AnalysisConfig(BaseModel):
    session_id: str
    dataset_id: str
    tool_id: str = Field(..., example="variant_calling_bcftools")
    min_read_depth: int = Field(default=20, ge=1)
    min_base_quality: int = Field(default=30, ge=0)
    ploidy: int = Field(default=2)
    min_mapping_quality: int = Field(default=20)
    threads: int = Field(default=4)
    # Condition C Human-in-the-Loop Audit Fields
    ai_recommendation_id: Optional[str] = None
    ai_decision: Optional[str] = Field(
        default=None,
        description="accepted | overridden | none"
    )

class CopilotQuery(BaseModel):
    session_id: str
    dataset_id: str
    cohort: str = "Novice"
    question: str
    current_depth: int = 20
    current_quality: int = 30
    variants: List[Dict[str, Any]] = []

class TelemetryEvent(BaseModel):
    session_id: str
    participant_id: str
    condition: str
    step_name: str
    event_type: str  # e.g., "ai_accepted", "ai_overridden", "bias_check_passed", "config_error"
    details: Dict[str, Any] = {}
    elapsed_ms: int