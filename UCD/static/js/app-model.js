const API_BASE_URL = "http://localhost:8000";

    // -----------------------------------------------------------------------
    // 1. STATE MANAGEMENT & EXPERIMENTAL TELEMETRY STORE
    // -----------------------------------------------------------------------
    const state = {
      condition: "UCD_B",
      conditionLabel: "Condition B: UCD-Improved Interface (ISO 9241-210)",
      backendConnected: false,
      sessionId: null,
      participantId: "P-001",
      cohort: "Novice",
      stepStartTime: Date.now(),
      currentStep: 1,
      maxCompletedStep: 0,
      selectedDataset: null,
      selectedPipeline: null,
      params: {
        depth: 20,
        qual: 30,
        vaf: 5.0,
        annotation: "ClinVar_ACMG_2026"
      },
      executionComplete: false,
      taskCompleted: false,
      lastAnalysisResult: null,
      selectedVariantIndex: 0,
      activeVariants: [],
      telemetry: {
        startTime: Date.now(),
        endTime: null,
        elapsedSeconds: 0,
        guardrailTriggers: 0,
        committedErrors: 0,
        activeWarnings: { depth: false, qual: false },
        events: []
      }
    };

    // Pre-loaded clinical datasets aligned with backend CONTROL_DATASETS
    const DATASETS = {
      ds_brca1_sample: {
        id: "ds_brca1_sample",
        name: "BRCA1_oncology_panel_anon.bam",
        format: "BAM",
        size: "142.4 MB",
        quality: "Q34",
        depth: "94.2x"
      },
      ds_cyp2d6_pgx: {
        id: "ds_cyp2d6_pgx",
        name: "CYP2D6_pharmacogenomics_anon.fastq",
        format: "FASTQ",
        size: "88.1 MB",
        quality: "Q36",
        depth: "82.0x"
      },
      ds_oncology: {
        id: "ds_oncology",
        name: "Oncology_Panel_GRCh38.bam",
        format: "BAM",
        size: "215.0 MB",
        quality: "Q35",
        depth: "120.0x"
      }
    };

    const PIPELINES = {
      somatic_oncology: {
        id: "variant_calling_bcftools",
        uiKey: "somatic_oncology",
        name: "Somatic Oncology Variant Detection",
        shortName: "Somatic Oncology"
      },
      germline_risk: {
        id: "variant_calling_bcftools",
        uiKey: "germline_risk",
        name: "Germline Hereditary Risk Analysis",
        shortName: "Germline Hereditary"
      },
      pharmacogenomics: {
        id: "variant_calling_bcftools",
        uiKey: "pharmacogenomics",
        name: "Pharmacogenomics Drug Response Screening",
        shortName: "Pharmacogenomics"
      }
    };

    // Default / Fallback Clinical Variants (Enriched with backend variant data when executed)
    const FALLBACK_VALID_VARIANTS = [
      {
        gene: "BRCA1",
        rsid: "rs80357906",
        chromosome: "chr17",
        position: 43092919,
        ref: "G",
        alt: "A",
        depth: "38x",
        quality: "Q42",
        classification: "Pathogenic",
        badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
        clinical_significance: "Pathogenic (Hereditary Breast/Ovarian Cancer)",
        bioImpact: "Loss-of-function variant in BRCA1 impairing homologous recombination DNA repair, significantly elevating lifetime breast and ovarian cancer susceptibility.",
        clinicalAction: "Eligible for PARP inhibitor targeted therapy (e.g., Olaparib) per NCCN Oncology Guidelines. Recommend genetic counseling and cascade family screening."
      },
      {
        gene: "CYP2D6",
        rsid: "rs3892097",
        chromosome: "chr22",
        position: 42128945,
        ref: "C",
        alt: "T",
        depth: "44x",
        quality: "Q45",
        classification: "Drug Response",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
        clinical_significance: "Drug Response (Poor Metabolizer - Tamoxifen/Codeine)",
        bioImpact: "Splicing defect (*4 allele) causing abolished CYP2D6 enzymatic activity, preventing bioactivation of codeine to morphine and tamoxifen to endoxifen.",
        clinicalAction: "CPIC Level A Guideline: Avoid codeine and tramadol due to lack of efficacy; consider aromatase inhibitor or alternative non-CYP2D6 substrate therapy."
      }
    ];

    // -----------------------------------------------------------------------