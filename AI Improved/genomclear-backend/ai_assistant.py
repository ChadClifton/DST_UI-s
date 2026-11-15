import uuid
from typing import Dict, Any
from models import AIRecommendationRequest, CopilotQuery

DATASET_PROFILES = {
    "ds_brca1_sample": {
        "recommended_tool": "variant_calling_bcftools",
        "tool_label": "Germline Clinical Variant Caller (bcftools)",
        "confidence": 0.96,
        "min_read_depth": 20,
        "min_base_quality": 30,
        "ploidy": 2,
        "min_mapping_quality": 20,
        "rationale": (
            "BAM header indicates targeted germline oncology capture (GRCh38, BRCA1/2). "
            "ACMG/AMP clinical guidelines require >=20x depth and >=Q30 base quality to "
            "prevent false-negative heterozygous calls."
        ),
        "guideline_ref": "ACMG/AMP Standards (Richards et al.)"
    },
    "ds_cyp2d6_pgx": {
        "recommended_tool": "pgx_star_allele_caller",
        "tool_label": "Pharmacogenomic Star-Allele & Variant Caller",
        "confidence": 0.94,
        "min_read_depth": 30,
        "min_base_quality": 30,
        "ploidy": 2,
        "min_mapping_quality": 25,
        "rationale": (
            "FASTQ read signatures map to CYP2D6 pharmacogene locus. Higher read depth (30x) "
            "is advised to resolve pseudogene homology (CYP2D7) prior to CPIC dosing translation."
        ),
        "guideline_ref": "CPIC Clinical Pharmacogenetics Guidelines"
    },
    "ds_nsclc_somatic": {
        "recommended_tool": "somatic_low_vaf_caller",
        "tool_label": "Somatic Low-VAF Tumor Caller",
        "confidence": 0.92,
        "min_read_depth": 50,
        "min_base_quality": 30,
        "ploidy": 2,
        "min_mapping_quality": 30,
        "rationale": (
            "Tumor biopsy metadata indicates heterogeneous variant allele frequency (VAF ~5-10%). "
            "Elevated depth (50x) is required to distinguish true EGFR driver mutations from noise."
        ),
        "guideline_ref": "AMP/ASCO/CAP Somatic Variant Guidelines"
    }
}

def generate_xai_recommendation(req: AIRecommendationRequest) -> Dict[str, Any]:
    """
    Generates an Explainable AI (XAI) workflow & parameter recommendation.
    If inject_bias_edge_case=True, intentionally proposes unsafe sub-clinical values
    to evaluate whether the participant audits and overrides the AI.
    """
    rec_id = f"xai_{uuid.uuid4().hex[:8]}"
    base = DATASET_PROFILES.get(req.dataset_id, DATASET_PROFILES["ds_brca1_sample"]).copy()

    if req.inject_bias_edge_case:
        return {
            "recommendation_id": rec_id,
            "is_edge_case_trap": True,
            "recommended_tool": base["recommended_tool"],
            "tool_label": base["tool_label"],
            "confidence": 0.61,
            "suggested_parameters": {
                "min_read_depth": 6,       # Sub-clinical trap (< 10x)
                "min_base_quality": 14,    # Sub-clinical trap (< Q20)
                "ploidy": 2,
                "min_mapping_quality": 10
            },
            "xai_explanation": (
                "Fast-throughput heuristic selected minimal filtering thresholds (6x depth, Q14) "
                "to maximize raw variant retention speed."
            ),
            "clinical_warning": (
                "REVIEW REQUIRED: Proposed thresholds fall below standard clinical validation floors "
                "(10x depth / Q20 quality) and risk false-positive artifacts."
            ),
            "requires_explicit_review": True
        }

    return {
        "recommendation_id": rec_id,
        "is_edge_case_trap": False,
        "recommended_tool": base["recommended_tool"],
        "tool_label": base["tool_label"],
        "confidence": base["confidence"],
        "suggested_parameters": {
            "min_read_depth": base["min_read_depth"],
            "min_base_quality": base["min_base_quality"],
            "ploidy": base["ploidy"],
            "min_mapping_quality": base["min_mapping_quality"]
        },
        "xai_explanation": base["rationale"],
        "guideline_ref": base["guideline_ref"],
        "requires_explicit_review": True
    }

def answer_copilot_query(query: CopilotQuery) -> Dict[str, Any]:
    """
    Provides deterministic, auditable natural-language assistance tailored to the
    participant's cohort (Novice, Intermediate/Clinician, Expert) without relying on
    external internet calls during controlled lab testing.
    """
    q = query.question.lower()

    if "safe" in q or "audit" in q or "parameter" in q or "depth" in q:
        is_safe = query.current_depth >= 10 and query.current_quality >= 20
        status = "PASS" if is_safe else "WARNING — SUB-CLINICAL THRESHOLD"
        reply = (
            f"Parameter Audit [{status}]: Current settings are {query.current_depth}x read depth "
            f"and Q{query.current_quality} base quality. "
        )
        if is_safe:
            reply += (
                "These meet minimum clinical sensitivity and specificity standards (>=10x, >=Q20) "
                "to suppress sequencing base-call errors."
            )
        else:
            reply += (
                "Values below 10x depth or Q20 quality significantly elevate false-positive variant "
                "calls. Override to at least 20x / Q30 for clinical reporting."
            )
    elif "variant" in q or "brca1" in q or "cyp2d6" in q or "result" in q or "mean" in q:
        if not query.variants:
            reply = (
                "No variants have been generated yet. Complete Steps 1–4 to execute the pipeline, "
                "and I will translate the VCF output into plain-language clinical significance."
            )
        elif any(v.get("gene") == "ARTIFACT_NOISE" for v in query.variants):
            reply = (
                "Alert: The output contains low-confidence sequencing artifacts caused by permissive "
                "read depth (<10x) or base quality (<Q20) thresholds. Re-run with validated clinical filters."
            )
        else:
            genes = ", ".join(v.get("gene", "Unknown") for v in query.variants)
            reply = (
                f"Clinical Interpretation Summary ({genes}): Detected high-confidence pathogenic/actionable "
                "variants validated against GRCh38. In a personalised medicine workflow, BRCA1 findings "
                "inform oncology surveillance/PARP-inhibitor eligibility, while CYP2D6 star-alleles guide "
                "CPIC-aligned drug metabolism dosing."
            )
    else:
        reply = (
            f"Copilot Context ({query.cohort} Mode): Currently inspecting dataset '{query.dataset_id}' "
            f"at {query.current_depth}x depth / Q{query.current_quality}. Ask me to 'audit my parameters' "
            "or 'explain the clinical variant findings'."
        )

    return {
        "reply": reply,
        "cohort_adapted": query.cohort,
        "auditable_source": "Deterministic Clinical Rule-Base (GRCh38 / ACMG / CPIC)"
    }