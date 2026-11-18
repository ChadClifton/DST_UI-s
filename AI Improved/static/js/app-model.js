const API_BASE = '/api';

    const state = {
      condition: 'Condition_C_AI_Enhanced',
      backendConnected: false,
      sessionId: 'local_' + Math.random().toString(36).substring(2, 8),
      cohort: 'Intermediate', // Novice | Intermediate | Expert
      currentStep: 1,
      maxCompletedStep: 0,
      selectedDataset: null,
      selectedPipeline: null,
      params: {
        depth: 20,
        qual: 25,
        ploidy: 2,
        mapq: 20,
        threads: 4
      },
      // XAI & Automation-Bias Experimental Tracking
      edgeCaseTestActive: false,
      aiPipeProposal: null,
      aiParamProposal: null,
      taskCompleted: false,
      variants: [],
      telemetry: {
        startTime: Date.now(),
        elapsedSeconds: 0,
        aiAccepted: 0,
        aiOverridden: 0,
        biasChecksPassed: 0,
        guardrailsTriggered: 0,
        committedErrors: 0,
        activeWarnings: { depth: false, qual: false },
        events: []
      }
    };

    // Dataset knowledge base with XAI rationales
    const DATASETS = {
      ds_brca1_sample: {
        id: 'ds_brca1_sample',
        name: 'BRCA1_oncology_panel_anon.bam',
        format: 'BAM',
        size: '142.4 MB',
        recommendedPipeline: 'germline_risk',
        pipeConfidence: '96%',
        pipeRationale: 'Header inspection of BRCA1_oncology_panel_anon.bam reveals GRCh38-aligned amplicons covering BRCA1/2 hereditary loci. ACMG/AMP diploid germline calling is optimal.',
        recommendedDepth: 30,
        recommendedQual: 30,
        paramConfidence: '94%',
        paramRationale: 'ACMG/AMP clinical guidelines require ≥30x coverage and Phred ≥Q30 (99.9% base accuracy) to avoid false-positive heterozygous germline calls.'
      },
      ds_cyp2d6_pgx: {
        id: 'ds_cyp2d6_pgx',
        name: 'CYP2D6_pharmacogenomics_anon.fastq',
        format: 'FASTQ',
        size: '88.1 MB',
        recommendedPipeline: 'pharmacogenomics',
        pipeConfidence: '98%',
        pipeRationale: 'Sequence motifs in CYP2D6_pharmacogenomics_anon.fastq map to cytochrome P450 star-allele regions. CPIC/PharmGKB metabolizer phenotyping is recommended.',
        recommendedDepth: 25,
        recommendedQual: 30,
        paramConfidence: '95%',
        paramRationale: 'CPIC star-allele calling requires Phred ≥Q30 and ≥25x read depth to distinguish functional CYP2D6 alleles from CYP2D7 pseudogene homology.'
      },
      ds_somatic_egfr: {
        id: 'ds_somatic_egfr',
        name: 'NSCLC_EGFR_somatic_biopsy.bam',
        format: 'BAM',
        size: '215.0 MB',
        recommendedPipeline: 'somatic_oncology',
        pipeConfidence: '95%',
        pipeRationale: 'High-depth tumor biopsy BAM targeting EGFR/KRAS hotspots. Somatic variant detection with COSMIC/OncoKB annotation is recommended.',
        recommendedDepth: 40,
        recommendedQual: 30,
        paramConfidence: '93%',
        paramRationale: 'Tumor heterogeneity requires higher minimum coverage (≥40x) and Q30 base quality to reliably separate low-VAF somatic mutations from background noise.'
      }
    };

    const PIPELINES = {
      germline_risk: { id: 'germline_risk', name: 'Germline Hereditary Risk Analysis' },
      pharmacogenomics: { id: 'pharmacogenomics', name: 'Pharmacogenomics Drug Response Screening' },
      somatic_oncology: { id: 'somatic_oncology', name: 'Somatic Oncology Tumor Profiling' }
    };

    let timerInterval = null;
