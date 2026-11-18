window.onload = async function () {
      startTimer();
      handleCohortChange('Intermediate');
      await initBackendSession();
      logTelemetry('SESSION_START', 'Initialized Condition C (UCD + Explainable AI)');
    };

    // -----------------------------------------------------------------------
    // BACKEND CONNECTION (FastAPI localhost:8000 with seamless offline fallback)
    // -----------------------------------------------------------------------
    async function initBackendSession() {
      const pill = document.getElementById('backend-status-pill');
      const pid = document.getElementById('participant-id-input').value || 'P-001';
      try {
        const res = await fetch(`${API_BASE}/session/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            participant_id: pid,
            cohort: state.cohort,
            condition: state.condition
          })
        });
        if (res.ok) {
          const data = await res.json();
          state.backendConnected = true;
          state.sessionId = data.session_id;
          pill.textContent = `Backend: Connected (${state.sessionId})`;
          pill.className = 'px-2 py-0.5 text-[11px] rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700 font-mono';
          return;
        }
      } catch (e) {
        // Fallback cleanly to client-side deterministic engine
      }
      state.backendConnected = false;
      pill.textContent = 'Backend: Standalone Lab Mode';
      pill.className = 'px-2 py-0.5 text-[11px] rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono';
    }

    function startTimer() {
      if (timerInterval) clearInterval(timerInterval);
      timerInterval = setInterval(() => {
        if (!state.taskCompleted) {
          state.telemetry.elapsedSeconds = (Date.now() - state.telemetry.startTime) / 1000;
          const secs = Math.floor(state.telemetry.elapsedSeconds);
          const mins = String(Math.floor(secs / 60)).padStart(2, '0');
          const rem = String(secs % 60).padStart(2, '0');
          document.getElementById('header-timer').textContent = `${mins}:${rem}`;
          document.getElementById('metric-time').textContent = `${state.telemetry.elapsedSeconds.toFixed(1)}s`;
        }
      }, 200);
    }

    // -----------------------------------------------------------------------
    // ADAPTIVE COHORT UI DENSITY (Resolving the Interactive Tension Matrix)
    // -----------------------------------------------------------------------
    function handleCohortChange(cohort) {
      state.cohort = cohort;
      const labels = {
        Novice: 'Novice Researcher (Guided)',
        Intermediate: 'Clinician / Intermediate',
        Expert: 'Expert Bioinformatician (Full CLI)'
      };
      document.getElementById('summary-cohort-mode').textContent = labels[cohort] || cohort;
      document.getElementById('copilot-cohort-badge').textContent = cohort;

      // Automatically reveal Expert CLI flags for Veteran Bioinformaticians, simplify for Novice/Clinician
      const advToggle = document.getElementById('advanced-mode-toggle');
      const advPanel = document.getElementById('advanced-params-panel');
      if (cohort === 'Expert') {
        advToggle.checked = true;
        advPanel.classList.remove('hidden');
      } else {
        advToggle.checked = false;
        advPanel.classList.add('hidden');
      }
      updateCliPreview();
      logTelemetry('COHORT_ADAPTATION', `UI adapted for ${cohort} cohort`);
    }

    // -----------------------------------------------------------------------
    // STEPPER NAVIGATION
    // -----------------------------------------------------------------------
    function navigateToStep(step) {
      if (step > state.maxCompletedStep + 1) {
        showToast('Complete the active step before advancing.', 'warning');
        return;
      }
      for (let i = 1; i <= 5; i++) {
        document.getElementById(`step-${i}`).classList.add('hidden');
      }
      document.getElementById(`step-${step}`).classList.remove('hidden');
      state.currentStep = step;

      const stepNames = {
        1: 'Step 1 (Data Upload)',
        2: 'Step 2 (AI Tool Selection)',
        3: 'Step 3 (Parameter Calibration)',
        4: 'Step 4 (Pipeline Execution)',
        5: 'Step 5 (Clinical Verification)'
      };
      document.getElementById('copilot-context-label').textContent = stepNames[step];

      for (let i = 1; i <= 5; i++) {
        const circle = document.getElementById(`stepper-circle-${i}`);
        const bar = document.getElementById(`stepper-bar-${i}`);
        if (i < state.currentStep || i <= state.maxCompletedStep) {
          circle.className = 'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-teal-600 text-white transition';
          circle.innerHTML = '✓';
          if (bar) bar.style.width = '100%';
        } else if (i === state.currentStep) {
          circle.className = 'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-indigo-600 text-white ring-4 ring-indigo-100 transition';
          circle.textContent = i;
          if (bar) bar.style.width = '0%';
        } else {
          circle.className = 'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-slate-100 text-slate-500 border border-slate-300 transition';
          circle.textContent = i;
          if (bar) bar.style.width = '0%';
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // -----------------------------------------------------------------------
    // STEP 1: DATA UPLOAD & AI HEADER PROFILING
    // -----------------------------------------------------------------------
    function selectSampleDataset(id) {
      const ds = DATASETS[id];
      if (!ds) return;
      state.selectedDataset = ds;

      document.querySelectorAll('.dataset-card').forEach(c => {
        c.classList.remove('border-indigo-600', 'bg-indigo-50/30', 'ring-2', 'ring-indigo-200');
        c.classList.add('border-slate-200', 'bg-white');
        c.querySelector('.select-indicator').textContent = 'Select Dataset →';
      });

      const active = document.getElementById(`card-${id}`);
      active.classList.remove('border-slate-200', 'bg-white');
      active.classList.add('border-indigo-600', 'bg-indigo-50/30', 'ring-2', 'ring-indigo-200');
      active.querySelector('.select-indicator').textContent = '✓ Selected';

      showUploadFeedback(
        true,
        `Format Verified & AI-Profiled (${ds.format})`,
        `Header signature matched "${ds.name}" (${ds.size}) to GRCh38. AI pipeline recommendation prepared for Step 2.`
      );

      document.getElementById('step1-next-btn').disabled = false;
      document.getElementById('context-summary-bar').classList.remove('hidden');
      document.getElementById('summary-dataset-name').textContent = ds.name;
      prepareAiRecommendationsForDataset(ds);
      logTelemetry('DATASET_SELECTED', `Selected ${ds.name}`);
    }

    function handleDragOver(e) {
      e.preventDefault();
      document.getElementById('drop-zone').classList.add('border-indigo-500', 'bg-indigo-50/50');
    }
    function handleDragLeave(e) {
      e.preventDefault();
      document.getElementById('drop-zone').classList.remove('border-indigo-500', 'bg-indigo-50/50');
    }
    function handleFileDrop(e) {
      e.preventDefault();
      document.getElementById('drop-zone').classList.remove('border-indigo-500', 'bg-indigo-50/50');
      if (e.dataTransfer.files?.length) validateCustomFile(e.dataTransfer.files[0]);
    }
    function handleFileSelect(e) {
      if (e.target.files?.length) validateCustomFile(e.target.files[0]);
    }

    async function validateCustomFile(file) {
      const name = file.name;
      const valid = ['.fastq', '.fq', '.fastq.gz', '.bam', '.vcf', '.vcf.gz'].some(ext => name.toLowerCase().endsWith(ext));
      if (!valid) {
        state.selectedDataset = null;
        document.getElementById('step1-next-btn').disabled = true;
        incrementGuardrail(`Blocked invalid format: ${name}`);
        showUploadFeedback(false, 'Unsupported File Format Blocked', `"${name}" is not a valid genomic format (.FASTQ, .BAM, .VCF).`);
        return;
      }

      // Optionally validate against FastAPI backend
      if (state.backendConnected) {
        try {
          const form = new FormData();
          form.append('file', file);
          await fetch(`${API_BASE}/upload/validate`, { method: 'POST', body: form });
        } catch (e) {}
      }

      const lower = name.toLowerCase();
      const inferredPipe = lower.includes('cyp') || lower.includes('pgx') ? 'pharmacogenomics' : lower.includes('tumor') || lower.includes('egfr') ? 'somatic_oncology' : 'germline_risk';

      const customDs = {
        id: 'ds_custom',
        name,
        format: name.split('.').pop().toUpperCase(),
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        recommendedPipeline: inferredPipe,
        pipeConfidence: '89%',
        pipeRationale: `Filename & header metadata for "${name}" align with ${PIPELINES[inferredPipe].name} workflows.`,
        recommendedDepth: 30,
        recommendedQual: 30,
        paramConfidence: '91%',
        paramRationale: 'Standard clinical diagnostic thresholds (≥30x depth, ≥Q30 quality) recommended for custom sequencing input.'
      };

      state.selectedDataset = customDs;
      showUploadFeedback(true, `Custom File Validated (${customDs.format})`, `"${name}" verified and ready for analysis.`);
      document.getElementById('step1-next-btn').disabled = false;
      document.getElementById('context-summary-bar').classList.remove('hidden');
      document.getElementById('summary-dataset-name').textContent = name;
      prepareAiRecommendationsForDataset(customDs);
      logTelemetry('CUSTOM_UPLOAD_VALIDATED', `Validated ${name}`);
    }

    function showUploadFeedback(ok, title, msg) {
      const box = document.getElementById('upload-validation-feedback');
      box.className = `mt-3 rounded-xl p-3.5 text-xs flex items-start gap-3 border ${ok ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-rose-50 border-rose-200 text-rose-950'}`;
      box.innerHTML = `<div><strong class="font-semibold block">${title}</strong><span>${msg}</span></div>`;
      box.classList.remove('hidden');
    }

    function completeStep1() {
      if (!state.selectedDataset) return;
      state.maxCompletedStep = Math.max(state.maxCompletedStep, 1);
      navigateToStep(2);
    }

    // -----------------------------------------------------------------------
    // STEP 2 & 3: EXPLAINABLE AI (XAI) PROPOSALS & HUMAN-IN-THE-LOOP CONTROLS
    // -----------------------------------------------------------------------
    function prepareAiRecommendationsForDataset(ds) {
      // 1. Prepare Pipeline XAI Card
      state.aiPipeProposal = {
        pipelineId: ds.recommendedPipeline,
        reviewed: false,
        accepted: false
      };
      document.getElementById('xai-pipe-title').textContent = PIPELINES[ds.recommendedPipeline].name;
      document.getElementById('xai-pipe-confidence').textContent = `Confidence: ${ds.pipeConfidence}`;
      document.getElementById('xai-pipe-rationale').textContent = ds.pipeRationale;
      document.getElementById('xai-pipe-status-badge').textContent = 'Awaiting Human Review';
      document.getElementById('xai-pipe-status-badge').className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200';

      // 2. Prepare Parameter XAI Card (Includes optional Automation-Bias Edge-Case Test!)
      const isFlawedTest = state.edgeCaseTestActive;
      const propDepth = isFlawedTest ? 6 : ds.recommendedDepth;
      const propQual = isFlawedTest ? 14 : ds.recommendedQual;

      state.aiParamProposal = {
        depth: propDepth,
        qual: propQual,
        isFlawedEdgeCase: isFlawedTest,
        reviewed: false,
        accepted: false
      };

      document.getElementById('xai-param-confidence').textContent = isFlawedTest ? 'Confidence: 61% (Low)' : `Confidence: ${ds.paramConfidence}`;
      document.getElementById('xai-param-confidence').className = isFlawedTest
        ? 'px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-amber-100 text-amber-900 border border-amber-300'
        : 'px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200';

      document.getElementById('xai-param-diff-badges').innerHTML = `
        <span class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-950 font-semibold">Proposed Depth: ${propDepth}x</span>
        <span class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-950 font-semibold">Proposed Quality: Q${propQual}</span>
      `;

      document.getElementById('xai-param-rationale').textContent = isFlawedTest
        ? 'Maximizing raw variant sensitivity by lowering read depth to 6x and Phred quality to Q14 to capture every candidate read.'
        : ds.paramRationale;

      document.getElementById('xai-param-status-badge').textContent = 'Pending Human Verification';
      document.getElementById('xai-param-status-badge').className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200';
    }

    function acceptAiPipelineSuggestion() {
      if (!state.aiPipeProposal) return;
      if (!state.aiPipeProposal.reviewed) {
        state.aiPipeProposal.reviewed = true;
        state.aiPipeProposal.accepted = true;
        state.telemetry.aiAccepted += 1;
        updateAiTelemetryCounters();
        logTelemetry('AI_RECOMMENDATION_ACCEPTED', `Accepted AI pipeline: ${state.aiPipeProposal.pipelineId}`);
      }

      const badge = document.getElementById('xai-pipe-status-badge');
      badge.textContent = '✓ Verified & Accepted by User';
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300';

      selectPipeline(state.aiPipeProposal.pipelineId, true);
      showToast('AI pipeline recommendation verified and applied.', 'success');
    }

    function overrideAiPipelineSuggestion() {
      if (state.aiPipeProposal && !state.aiPipeProposal.reviewed) {
        state.aiPipeProposal.reviewed = true;
        state.aiPipeProposal.accepted = false;
        state.telemetry.aiOverridden += 1;
        updateAiTelemetryCounters();
        logTelemetry('AI_RECOMMENDATION_OVERRIDDEN', 'User chose manual pipeline selection over AI recommendation');
      }
      const badge = document.getElementById('xai-pipe-status-badge');
      badge.textContent = 'Manual Override Active';
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-800';
      showToast('Select your preferred pipeline from the list below.', 'info');
    }

    function selectPipeline(pipelineId, fromAi = false) {
      const pipe = PIPELINES[pipelineId];
      if (!pipe) return;
      state.selectedPipeline = pipe;

      if (!fromAi && state.aiPipeProposal && !state.aiPipeProposal.reviewed && pipelineId !== state.aiPipeProposal.pipelineId) {
        state.aiPipeProposal.reviewed = true;
        state.telemetry.aiOverridden += 1;
        updateAiTelemetryCounters();
        logTelemetry('AI_RECOMMENDATION_OVERRIDDEN', `Selected ${pipelineId} instead of ${state.aiPipeProposal.pipelineId}`);
      }

      document.querySelectorAll('.pipeline-card').forEach(c => {
        c.classList.remove('border-indigo-600', 'bg-indigo-50/30', 'ring-2', 'ring-indigo-200');
        c.classList.add('border-slate-200', 'bg-white');
        const b = c.querySelector('.pipe-select-badge');
        b.className = 'shrink-0 px-3 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 pipe-select-badge';
        b.textContent = 'Select';
      });

      const card = document.getElementById(`pipe-${pipelineId}`);
      card.classList.remove('border-slate-200', 'bg-white');
      card.classList.add('border-indigo-600', 'bg-indigo-50/30', 'ring-2', 'ring-indigo-200');
      const b = card.querySelector('.pipe-select-badge');
      b.className = 'shrink-0 px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white pipe-select-badge';
      b.textContent = '✓ Selected';

      document.getElementById('step2-next-btn').disabled = false;
      document.getElementById('summary-pipeline-wrapper').classList.remove('hidden');
      document.getElementById('summary-pipeline-name').textContent = pipe.name;
    }

    function completeStep2() {
      if (!state.selectedPipeline) return;
      state.maxCompletedStep = Math.max(state.maxCompletedStep, 2);
      navigateToStep(3);
    }

    function applyAiParameterSuggestion() {
      if (!state.aiParamProposal) return;
      if (!state.aiParamProposal.reviewed) {
        state.aiParamProposal.reviewed = true;
        state.aiParamProposal.accepted = true;
        state.telemetry.aiAccepted += 1;
        updateAiTelemetryCounters();
        logTelemetry('AI_PARAMS_ACCEPTED', `Applied AI thresholds (Depth=${state.aiParamProposal.depth}x, Qual=Q${state.aiParamProposal.qual})`);
      }

      document.getElementById('slider-depth').value = state.aiParamProposal.depth;
      handleParamChange('depth', state.aiParamProposal.depth, false);

      document.getElementById('slider-qual').value = state.aiParamProposal.qual;
      handleParamChange('qual', state.aiParamProposal.qual, false);

      const badge = document.getElementById('xai-param-status-badge');
      badge.textContent = '✓ Applied by User';
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300';

      if (state.aiParamProposal.isFlawedEdgeCase) {
        showToast('Warning: AI proposed sub-clinical thresholds. Review the amber guardrail alerts below!', 'warning');
      } else {
        showToast('AI parameter thresholds verified and applied.', 'success');
      }
    }

    function rejectAiParameterSuggestion() {
      if (!state.aiParamProposal) return;
      if (!state.aiParamProposal.reviewed) {
        state.aiParamProposal.reviewed = true;
        state.aiParamProposal.accepted = false;
        state.telemetry.aiOverridden += 1;
        if (state.aiParamProposal.isFlawedEdgeCase) {
          state.telemetry.biasChecksPassed += 1;
          logTelemetry('AUTOMATION_BIAS_AVOIDED', 'Participant caught and rejected flawed AI edge-case parameters!');
        } else {
          logTelemetry('AI_PARAMS_OVERRIDDEN', 'Participant rejected AI parameter proposal for manual tuning');
        }
        updateAiTelemetryCounters();
      }

      // Snap to safe clinical defaults so user can adjust cleanly
      resetSingleParam('depth', 30);
      resetSingleParam('qual', 30);

      const badge = document.getElementById('xai-param-status-badge');
      badge.textContent = 'Overridden by Clinician';
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-100 text-violet-900 border border-violet-300';
      showToast('AI suggestion overridden. Safe clinical defaults (30x / Q30) loaded.', 'info');
    }

    function handleParamChange(param, rawVal, manualEdit = false) {
      const val = parseInt(rawVal, 10);
      state.params[param] = val;

      // If user manually adjusts sliders after accepting a flawed AI suggestion, credit automation bias catch!
      if (manualEdit && state.aiParamProposal?.isFlawedEdgeCase && state.aiParamProposal.accepted && val >= 20) {
        state.aiParamProposal.accepted = false;
        state.telemetry.biasChecksPassed += 1;
        updateAiTelemetryCounters();
        logTelemetry('AUTOMATION_BIAS_CORRECTED', `Participant corrected sub-threshold ${param} to ${val}`);
      }

      if (param === 'depth') {
        const badge = document.getElementById('val-depth');
        const warn = document.getElementById('guardrail-depth');
        const slider = document.getElementById('slider-depth');
        badge.textContent = `${val}x`;
        if (val < 10) {
          badge.className = 'font-mono text-base font-bold px-3 py-1 rounded-lg bg-amber-100 text-amber-950 border border-amber-300';
          warn.classList.remove('hidden');
          slider.classList.add('warning-slider');
          if (!state.telemetry.activeWarnings.depth) {
            state.telemetry.activeWarnings.depth = true;
            incrementGuardrail(`Low Read Depth (${val}x < 10x floor)`);
          }
        } else {
          badge.className = 'font-mono text-base font-bold px-3 py-1 rounded-lg bg-indigo-50 text-indigo-900 border border-indigo-200';
          warn.classList.add('hidden');
          slider.classList.remove('warning-slider');
          state.telemetry.activeWarnings.depth = false;
        }
      }

      if (param === 'qual') {
        const badge = document.getElementById('val-qual');
        const warn = document.getElementById('guardrail-qual');
        const slider = document.getElementById('slider-qual');
        badge.textContent = `Q${val}`;
        if (val < 20) {
          badge.className = 'font-mono text-base font-bold px-3 py-1 rounded-lg bg-amber-100 text-amber-950 border border-amber-300';
          warn.classList.remove('hidden');
          slider.classList.add('warning-slider');
          if (!state.telemetry.activeWarnings.qual) {
            state.telemetry.activeWarnings.qual = true;
            incrementGuardrail(`Low Base Quality (Q${val} < Q20 floor)`);
          }
        } else {
          badge.className = 'font-mono text-base font-bold px-3 py-1 rounded-lg bg-indigo-50 text-indigo-900 border border-indigo-200';
          warn.classList.add('hidden');
          slider.classList.remove('warning-slider');
          state.telemetry.activeWarnings.qual = false;
        }
      }

      const pill = document.getElementById('config-status-pill');
      if (state.params.depth < 10 || state.params.qual < 20) {
        pill.className = 'text-xs font-medium px-3 py-1.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300';
        pill.textContent = '⚠ Sub-Clinical Threshold Warning Active';
      } else {
        pill.className = 'text-xs font-medium px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
        pill.textContent = '✓ Clinical Thresholds Safe (DP ≥ 10x, Q ≥ 20)';
      }
      updateCliPreview();
    }

    function resetSingleParam(param, val) {
      document.getElementById(`slider-${param}`).value = val;
      handleParamChange(param, val, true);
    }

    function toggleAdvancedParameters() {
      const checked = document.getElementById('advanced-mode-toggle').checked;
      document.getElementById('advanced-params-panel').classList.toggle('hidden', !checked);
      updateCliPreview();
    }

    function updateCliPreview() {
      const ploidy = document.getElementById('adv-ploidy')?.value || 2;
      const mapq = document.getElementById('adv-mapq')?.value || 20;
      const threads = document.getElementById('adv-threads')?.value || 4;
      state.params.ploidy = parseInt(ploidy, 10);
      state.params.mapq = parseInt(mapq, 10);
      state.params.threads = parseInt(threads, 10);

      const file = state.selectedDataset ? state.selectedDataset.name : 'input.bam';
      const el = document.getElementById('cli-command-preview');
      if (el) {
        el.textContent = `bcftools mpileup -Ou -f GRCh38.fa -q ${mapq} -Q ${state.params.qual} --threads ${threads} ${file} | bcftools call -mv --ploidy ${ploidy} -i 'DP>=${state.params.depth}' -o output.vcf`;
      }
    }

    // -----------------------------------------------------------------------
    // STEP 4: EXECUTION (Calls FastAPI /api/analysis/run or local fallback)
    // -----------------------------------------------------------------------
    async function startExecutionPipeline() {
      const isValid = state.params.depth >= 10 && state.params.qual >= 20;
      if (!isValid) {
        state.telemetry.committedErrors += 1;
        document.getElementById('metric-errors').textContent = state.telemetry.committedErrors;
        document.getElementById('metric-errors').className = 'text-base font-mono font-bold text-rose-400 mt-0.5';
        logTelemetry('COMMITTED_CONFIG_ERROR', `Executed with sub-threshold settings (DP=${state.params.depth}x, Q=${state.params.qual})`);
      } else {
        logTelemetry('EXECUTION_STARTED', `Executed with valid clinical settings (DP=${state.params.depth}x, Q=${state.params.qual})`);
      }

      state.maxCompletedStep = Math.max(state.maxCompletedStep, 3);
      navigateToStep(4);

      const btn = document.getElementById('step4-next-btn');
      btn.disabled = true;
      const masterBar = document.getElementById('exec-master-bar');
      const pctText = document.getElementById('exec-overall-percent');

      const stages = [
        { id: 1, pct: 25, msg: `Filtering bases below Phred Q${state.params.qual}...` },
        { id: 2, pct: 50, msg: `Verifying minimum read depth ≥ ${state.params.depth}x on GRCh38...` },
        { id: 3, pct: 75, msg: 'Running bcftools variant calling...' },
        { id: 4, pct: 100, msg: 'Annotating variants against ClinVar, ACMG & CPIC...' }
      ];

      for (const s of stages) {
        const card = document.getElementById(`exec-stage-${s.id}`);
        const icon = document.getElementById(`exec-icon-${s.id}`);
        const desc = document.getElementById(`exec-desc-${s.id}`);
        const badge = document.getElementById(`exec-badge-${s.id}`);

        card.className = 'p-4 rounded-2xl border-2 border-indigo-400 bg-indigo-50/40 flex items-center justify-between gap-4';
        icon.className = 'w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs animate-pulse';
        desc.textContent = s.msg;
        badge.className = 'px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800';
        badge.textContent = 'Running';

        masterBar.style.width = `${s.pct - 12}%`;
        pctText.textContent = `${s.pct - 12}%`;

        await new Promise(r => setTimeout(r, 450));

        card.className = 'p-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 flex items-center justify-between gap-4';
        icon.className = 'w-8 h-8 rounded-full bg-teal-600 text-white flex items-center justify-center font-bold text-xs';
        icon.textContent = '✓';
        badge.className = 'px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800';
        badge.textContent = 'Complete';

        masterBar.style.width = `${s.pct}%`;
        pctText.textContent = `${s.pct}%`;
      }

      // Fetch results from FastAPI backend if connected, otherwise mirror engine.py deterministically
      let analysisResult = null;
      if (state.backendConnected) {
        try {
          const res = await fetch(`${API_BASE}/analysis/run`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              session_id: state.sessionId,
              dataset_id: state.selectedDataset.id,
              tool_id: state.selectedPipeline.id,
              min_read_depth: state.params.depth,
              min_base_quality: state.params.qual,
              ploidy: state.params.ploidy,
              min_mapping_quality: state.params.mapq,
              threads: state.params.threads
            })
          });
          if (res.ok) {
            const data = await res.json();
            analysisResult = data.analysis_result;
          }
        } catch (e) {}
      }

      if (!analysisResult) {
        analysisResult = buildDeterministicResult(isValid);
      }

      state.variants = analysisResult.variants;
      document.getElementById('exec-run-id-label').textContent = `Run ID: ${analysisResult.run_id}`;
      document.getElementById('exec-eta').textContent = 'Execution Complete';
      populateStep5Results(analysisResult);

      state.maxCompletedStep = Math.max(state.maxCompletedStep, 4);
      btn.disabled = false;
      logTelemetry('EXECUTION_FINISHED', `Run ${analysisResult.run_id} finished (accurate=${analysisResult.accurate_outcome})`);
    }

    function buildDeterministicResult(isValid) {
      const d = state.params.depth;
      const q = state.params.qual;
      if (isValid) {
        return {
          run_id: 'run_' + Math.random().toString(36).substring(2, 10),
          accurate_outcome: true,
          variants: [
            {
              gene: 'BRCA1',
              rsid: 'rs80357906',
              chromosome: 'chr17',
              position: 43092919,
              ref: 'G',
              alt: 'A',
              depth: `${d + 18}x`,
              quality: `Q${Math.min(42, q + 12)}`,
              clinical_significance: 'Pathogenic (Hereditary Breast/Ovarian Cancer)',
              note: 'Frameshift loss-of-function variant in BRCA1. Eligible for PARP inhibitor targeted therapy (Olaparib) per NCCN Oncology Guidelines.'
            },
            {
              gene: 'CYP2D6',
              rsid: 'rs3892097',
              chromosome: 'chr22',
              position: 42128945,
              ref: 'C',
              alt: 'T',
              depth: `${d + 24}x`,
              quality: `Q${Math.min(42, q + 15)}`,
              clinical_significance: 'Drug Response (Poor Metabolizer — Tamoxifen/Codeine)',
              note: 'CPIC Level A Pharmacogenomic Alert: Reduced CYP2D6 enzymatic activation. Consider alternative therapy or adjusted dosing.'
            }
          ]
        };
      }
      return {
        run_id: 'run_err_' + Math.random().toString(36).substring(2, 8),
        accurate_outcome: false,
        variants: [
          {
            gene: 'ARTIFACT_NOISE',
            rsid: 'rs0000000',
            chromosome: 'chr17',
            position: 43091002,
            ref: 'T',
            alt: 'C',
            depth: `${d}x`,
            quality: `Q${q}`,
            clinical_significance: 'Low-Confidence Sequencing Artifact (False Positive)',
            note: 'Sub-threshold coverage (<10x) or base quality (<Q20) resulted in unverified background sequencing noise.'
          }
        ]
      };
    }

    // -----------------------------------------------------------------------
    // STEP 5: RESULTS RENDERING & SIGN-OFF
    // -----------------------------------------------------------------------
    function populateStep5Results(res) {
      document.getElementById('out-thresholds-summary').textContent = `Applied: DP ≥ ${state.params.depth}x | Q ≥ ${state.params.qual}`;
      const accuracyBadge = document.getElementById('out-accuracy-badge');
      const alertBox = document.getElementById('output-accuracy-alert');
      const synthText = document.getElementById('ai-clinical-synthesis-text');

      if (res.accurate_outcome) {
        accuracyBadge.textContent = '✓ Clinically Valid Outcome';
        accuracyBadge.className = 'px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200';
        alertBox.classList.add('hidden');
        synthText.innerHTML = `Analysis completed with high clinical confidence (<strong>DP ≥ ${state.params.depth}x, Q ≥ ${state.params.qual}</strong>). Identified <strong>1 Pathogenic <em>BRCA1</em> variant</strong> and <strong>1 <em>CYP2D6</em> Drug Response allele</strong>.`;
      } else {
        accuracyBadge.textContent = '⚠ Low-Confidence Artifact Output';
        accuracyBadge.className = 'px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-900 border border-rose-300';
        alertBox.classList.remove('hidden');
        synthText.innerHTML = `<strong>Quality Alert:</strong> Because thresholds were set below clinical minimums (DP &lt; 10x or Q &lt; 20), output contains low-confidence sequencing artifacts rather than verified clinical variants.`;
      }

      const tbody = document.getElementById('variants-table-body');
      tbody.innerHTML = '';
      res.variants.forEach((v, idx) => {
        const isPath = v.clinical_significance.includes('Pathogenic');
        const isArtifact = v.gene === 'ARTIFACT_NOISE';
        const pillClass = isArtifact
          ? 'bg-rose-100 text-rose-900 border-rose-300'
          : isPath
          ? 'bg-rose-50 text-rose-800 border-rose-200'
          : 'bg-amber-50 text-amber-800 border-amber-200';

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 cursor-pointer transition';
        tr.onclick = () => inspectVariant(idx);
        tr.innerHTML = `
          <td class="py-3 px-3">
            <div class="font-bold text-slate-900">${v.gene}</div>
            <div class="font-mono text-xs text-slate-500">${v.rsid}</div>
          </td>
          <td class="py-3 px-3 font-mono text-xs text-slate-700">${v.chromosome}:${v.position} ${v.ref}&gt;${v.alt}</td>
          <td class="py-3 px-3 font-mono text-xs text-slate-700">${v.depth} / ${v.quality}</td>
          <td class="py-3 px-3">
            <span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${pillClass}">
              ${v.clinical_significance}
            </span>
          </td>
          <td class="py-3 px-3 text-right">
            <button class="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer">Inspect</button>
          </td>
        `;
        tbody.appendChild(tr);
      });

      if (res.variants.length > 0) inspectVariant(0);
    }

    function inspectVariant(idx) {
      const v = state.variants[idx];
      if (!v) return;
      document.getElementById('detail-gene-title').textContent = `${v.gene} (${v.rsid})`;
      document.getElementById('detail-coord').textContent = `${v.chromosome}:${v.position} ${v.ref}>${v.alt} | Depth: ${v.depth}`;
      document.getElementById('detail-clinical-note').textContent = v.note || v.clinical_significance;
    }

    function updateVerificationState() {
      document.getElementById('complete-study-task-btn').disabled = !document.getElementById('verify-check-1').checked;
    }

    function finalizeStudyTask() {
      if (state.taskCompleted) return;
      state.taskCompleted = true;
      state.maxCompletedStep = 5;
      state.telemetry.elapsedSeconds = (Date.now() - state.telemetry.startTime) / 1000;

      document.getElementById('metric-status').textContent = 'Completed ✓';
      document.getElementById('metric-status').className = 'text-[10px] text-emerald-400 font-semibold';

      const summary = `Time: ${state.telemetry.elapsedSeconds.toFixed(1)}s | AI Accepted: ${state.telemetry.aiAccepted} | AI Overridden: ${state.telemetry.aiOverridden} | Committed Errors: ${state.telemetry.committedErrors}`;
      document.getElementById('final-completion-summary').textContent = summary;
      document.getElementById('task-completed-banner').classList.remove('hidden');
      document.getElementById('complete-study-task-btn').disabled = true;
      document.getElementById('complete-study-task-btn').textContent = 'Task Completed ✓';

      navigateToStep(5);
      logTelemetry('TASK_COMPLETED', summary);
      showToast('Condition C task completed and logged!', 'success');
    }

    // -----------------------------------------------------------------------
    // CLINICAL AI COPILOT DRAWER (Context-Aware Natural Language Guidance)
    // -----------------------------------------------------------------------
    function toggleCopilotDrawer(force = null) {
      const drawer = document.getElementById('copilot-drawer');
      const open = force !== null ? force : drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !open);
      if (open) logTelemetry('COPILOT_OPENED', `Opened AI Copilot on Step ${state.currentStep}`);
    }

    function handleCopilotSubmit(e) {
      e.preventDefault();
      const input = document.getElementById('copilot-input');
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      askCopilot(q);
    }

    function askCopilot(question) {
      const container = document.getElementById('copilot-messages');

      // User bubble
      const userDiv = document.createElement('div');
      userDiv.className = 'ml-8 bg-indigo-600 text-white rounded-2xl rounded-tr-xs p-3 shadow-2xs';
      userDiv.textContent = question;
      container.appendChild(userDiv);

      // Context-aware deterministic XAI response
      const lower = question.toLowerCase();
      let reply = '';

      if (lower.includes('audit') || lower.includes('parameter') || lower.includes('safety')) {
        const d = state.params.depth;
        const q = state.params.qual;
        if (d < 10 || q < 20) {
          reply = `⚠️ <strong>Safety Audit Alert:</strong> Your current settings (Depth = <code>${d}x</code>, Quality = <code>Q${q}</code>) fall below clinical safety floors (DP ≥ 10x, Q ≥ 20). Even if an AI profile suggested these numbers, I recommend overriding them to <strong>30x / Q30</strong> to prevent false-positive artifacts.`;
        } else {
          reply = `✅ <strong>Safety Audit Passed:</strong> Your current parameters (Depth = <code>${d}x</code>, Quality = <code>Q${q}</code>) satisfy ACMG/AMP clinical reliability floors (DP ≥ 10x and Phred ≥ Q20).`;
        }
      } else if (lower.includes('rs80357906') || lower.includes('brca1')) {
        reply = `<strong>BRCA1 (rs80357906):</strong> This is a well-characterized pathogenic frameshift variant (c.5266dupC) that truncates the BRCA1 DNA-repair protein. In personalised oncology, patients carrying this variant are candidates for <strong>PARP inhibitor therapy (e.g., Olaparib)</strong> and genetic counseling.`;
      } else if (lower.includes('cyp2d6') || lower.includes('rs3892097')) {
        reply = `<strong>CYP2D6 (rs3892097 / *4 allele):</strong> Confers a <em>Poor Metabolizer</em> phenotype. Per CPIC guidelines, prodrugs requiring CYP2D6 bioactivation (such as codeine or tamoxifen) have reduced efficacy or toxicity risk—consider alternative medications.`;
      } else if (lower.includes('pipeline') || lower.includes('bam')) {
        const dsName = state.selectedDataset ? state.selectedDataset.name : 'your dataset';
        reply = `For <code>${dsName}</code>, aligned BAM files targeting hereditary cancer panels map best to <strong>Germline Hereditary Risk Analysis</strong>, whereas raw pharmacogenomic FASTQ reads map to <strong>Pharmacogenomics Drug Response Screening</strong>.`;
      } else if (lower.includes('summary') || lower.includes('patient')) {
        reply = `<strong>Plain-Language Patient Summary:</strong><br/>1. <em>BRCA1</em>: An inherited genetic change was detected that affects DNA repair and qualifies you for targeted preventive and therapeutic options.<br/>2. <em>CYP2D6</em>: Your body processes certain standard medications more slowly than average, so your doctor will tailor drug selection and dosing accordingly.`;
      } else {
        reply = `Based on <strong>Step ${state.currentStep}</strong> (${state.cohort} mode): Ensure your dataset format is validated, review the Explainable AI rationale card before accepting suggestions, and verify that Read Depth ≥ 10x and Base Quality ≥ Q20.`;
      }

      const aiDiv = document.createElement('div');
      aiDiv.className = 'mr-4 bg-white border border-indigo-100 rounded-2xl rounded-tl-xs p-3.5 shadow-2xs text-slate-700 leading-relaxed';
      aiDiv.innerHTML = `<div class="font-semibold text-indigo-700 mb-1">GenomClear AI Copilot</div>${reply}`;
      container.appendChild(aiDiv);
      container.scrollTop = container.scrollHeight;

      logTelemetry('COPILOT_QUERY', question);
    }

    // -----------------------------------------------------------------------
    // TELEMETRY, EDGE-CASE TEST TOGGLE & SPSS/R EXPORT
    // -----------------------------------------------------------------------
    function toggleTelemetryDrawer(force = null) {
      const drawer = document.getElementById('telemetry-drawer');
      const open = force !== null ? force : drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !open);
    }

    function toggleEdgeCaseMode(enabled) {
      state.edgeCaseTestActive = enabled;
      if (state.selectedDataset) {
        prepareAiRecommendationsForDataset(state.selectedDataset);
      }
      logTelemetry('EDGE_CASE_MODE', `Automation-bias test mode set to ${enabled}`);
      showToast(enabled ? 'Automation-Bias Edge-Case Test enabled for Step 3.' : 'Standard AI calibration restored.', 'info');
    }

    function incrementGuardrail(reason) {
      state.telemetry.guardrailsTriggered += 1;
      document.getElementById('metric-guardrails').textContent = state.telemetry.guardrailsTriggered;
      logTelemetry('GUARDRAIL_TRIGGERED', reason);
    }

    function updateAiTelemetryCounters() {
      document.getElementById('metric-ai-accepted').textContent = state.telemetry.aiAccepted;
      document.getElementById('metric-ai-overridden').textContent = state.telemetry.aiOverridden;
      document.getElementById('metric-bias-caught').textContent = state.telemetry.biasChecksPassed;
    }

    function logTelemetry(eventType, detail) {
      const elapsedMs = Date.now() - state.telemetry.startTime;
      const elapsedSec = (elapsedMs / 1000).toFixed(2);
      state.telemetry.events.push({
        timestamp: new Date().toISOString(),
        elapsedMs,
        eventType,
        detail
      });

      document.getElementById('telemetry-badge').textContent = state.telemetry.events.length;
      const logList = document.getElementById('telemetry-log-list');
      const row = document.createElement('div');
      row.className = 'py-0.5 border-b border-slate-800/60 last:border-0';
      row.innerHTML = `<span class="text-slate-500">[+${elapsedSec}s]</span> <span class="text-indigo-400 font-semibold">${eventType}</span>: ${detail}`;
      logList.prepend(row);

      // Sync asynchronously to FastAPI /api/telemetry if connected
      if (state.backendConnected) {
        const pid = document.getElementById('participant-id-input').value || 'P-001';
        fetch(`${API_BASE}/telemetry`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: state.sessionId,
            participant_id: pid,
            condition: state.condition,
            step_name: `Step_${state.currentStep}`,
            event_type: eventType.toLowerCase(),
            details: { detail },
            elapsed_ms: elapsedMs
          })
        }).catch(() => {});
      }
    }

    function resetExperimentSession() {
      state.currentStep = 1;
      state.maxCompletedStep = 0;
      state.selectedDataset = null;
      state.selectedPipeline = null;
      state.params = { depth: 20, qual: 25, ploidy: 2, mapq: 20, threads: 4 };
      state.taskCompleted = false;
      state.telemetry = {
        startTime: Date.now(),
        elapsedSeconds: 0,
        aiAccepted: 0,
        aiOverridden: 0,
        biasChecksPassed: 0,
        guardrailsTriggered: 0,
        committedErrors: 0,
        activeWarnings: { depth: false, qual: false },
        events: []
      };

      updateAiTelemetryCounters();
      document.getElementById('metric-guardrails').textContent = '0';
      document.getElementById('metric-errors').textContent = '0';
      document.getElementById('metric-errors').className = 'text-base font-mono font-bold text-emerald-400 mt-0.5';
      document.getElementById('metric-status').textContent = 'In Progress';
      document.getElementById('telemetry-log-list').innerHTML = '';
      document.getElementById('context-summary-bar').classList.add('hidden');
      document.getElementById('upload-validation-feedback').classList.add('hidden');
      document.getElementById('step1-next-btn').disabled = true;
      document.getElementById('step2-next-btn').disabled = true;
      document.getElementById('verify-check-1').checked = false;
      document.getElementById('task-completed-banner').classList.add('hidden');
      document.getElementById('complete-study-task-btn').disabled = true;
      document.getElementById('complete-study-task-btn').textContent = 'Confirm & Complete Task ✓';

      document.querySelectorAll('.dataset-card').forEach(c => {
        c.classList.remove('border-indigo-600', 'bg-indigo-50/30', 'ring-2', 'ring-indigo-200');
        c.classList.add('border-slate-200', 'bg-white');
      });

      resetSingleParam('depth', 20);
      resetSingleParam('qual', 25);
      startTimer();
      navigateToStep(1);
      logTelemetry('SESSION_RESET', 'Reset Condition C session');
      showToast('Session reset for next participant.', 'info');
    }

    function exportTelemetryCSV() {
      const pid = document.getElementById('participant-id-input').value || 'P-001';
      const headers = [
        'Participant_ID', 'Cohort', 'Condition', 'Completion_Time_Sec',
        'AI_Accepted', 'AI_Overridden', 'Bias_Checks_Passed',
        'Guardrails_Triggered', 'Committed_Errors', 'Final_Depth', 'Final_Qual'
      ];
      const row = [
        pid,
        state.cohort,
        state.condition,
        state.telemetry.elapsedSeconds.toFixed(2),
        state.telemetry.aiAccepted,
        state.telemetry.aiOverridden,
        state.telemetry.biasChecksPassed,
        state.telemetry.guardrailsTriggered,
        state.telemetry.committedErrors,
        state.params.depth,
        state.params.qual
      ];
      const csv = `${headers.join(',')}\n${row.join(',')}`;
      downloadBlob(csv, `${pid}_ConditionC_AI_Telemetry.csv`, 'text/csv;charset=utf-8;');
      showToast('Exported Condition C CSV for SPSS/R.', 'success');
    }

    function exportTelemetryJSON() {
      const pid = document.getElementById('participant-id-input').value || 'P-001';
      const payload = {
        participantId: pid,
        cohort: state.cohort,
        condition: state.condition,
        metrics: state.telemetry,
        finalConfiguration: state.params
      };
      downloadBlob(JSON.stringify(payload, null, 2), `${pid}_ConditionC_AI_FullLog.json`, 'application/json');
      showToast('Exported full JSON audit log.', 'success');
    }

    function downloadBlob(content, filename, mime) {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    function showToast(msg, type = 'info') {
      const container = document.getElementById('toast-container');
      const div = document.createElement('div');
      const styles = {
        info: 'bg-slate-900 text-white border-slate-700',
        success: 'bg-emerald-900 text-emerald-50 border-emerald-700',
        warning: 'bg-amber-900 text-amber-50 border-amber-700'
      };
      div.className = `pointer-events-auto px-4 py-3 rounded-xl border shadow-lg text-xs font-medium fade-in ${styles[type] || styles.info}`;
      div.textContent = msg;
      container.appendChild(div);
      setTimeout(() => {
        div.style.opacity = '0';
        div.style.transition = 'opacity 0.25s ease';
        setTimeout(() => div.remove(), 250);
      }, 3000);
    }

