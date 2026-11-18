const API_BASE_URL = "";

    const state = {
      sessionId: null,
      participantId: "P-001",
      cohort: "Novice",
      condition: "Condition_A_Standard",
      startTime: Date.now(),
      elapsedSeconds: 0,
      dataset: "ds_brca1_sample",
      pipeline: "variant_calling_bcftools",
      depth: 20,
      qual: 30,
      taskCompleted: false,
      events: []
    };
