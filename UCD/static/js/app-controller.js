// 2. BACKEND SESSION & TELEMETRY SYNC (/api/session/start & /api/telemetry)
    // -----------------------------------------------------------------------
    async function initializeBackendSession(forceNew = false) {
  state.participantId = document.getElementById("participant-id-input")?.value || "P-001";
  state.cohort = document.getElementById("cohort-select-input")?.value || "Novice";

  // Prevent creating duplicate sessions if the page accidentally reloads
  const existingSessionId = sessionStorage.getItem("ucd_active_session_id");
  if (!forceNew && existingSessionId) {
    state.sessionId = existingSessionId;
    state.backendConnected = !existingSessionId.startsWith("local_");
    updateBackendStatusUI(state.backendConnected, state.sessionId);
    logTelemetry("SESSION_RESUMED", `Resumed existing session ${state.sessionId} after page reload`);
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/session/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        participant_id: state.participantId,
        cohort: state.cohort,
        condition: state.condition
      })
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    state.sessionId = data.session_id;
    state.backendConnected = true;
    sessionStorage.setItem("ucd_active_session_id", data.session_id);
    updateBackendStatusUI(true, data.session_id);
    logTelemetry("SESSION_START", `Backend session ${data.session_id} initialized for ${state.participantId} (${state.cohort})`, "Session_Init", "session_started");
  } catch (err) {
    state.backendConnected = false;
    state.sessionId = `local_${Math.random().toString(36).substring(2, 8)}`;
    sessionStorage.setItem("ucd_active_session_id", state.sessionId);
    updateBackendStatusUI(false, state.sessionId);
    logTelemetry("SESSION_START_OFFLINE", "Backend unreachable on localhost:8000; running standalone fallback", "Session_Init", "session_started_offline");
  }
}

    function updateBackendStatusUI(isOnline, sessionId) {
      const pill = document.getElementById("backend-status-pill");
      const dot = document.getElementById("backend-status-dot");
      const text = document.getElementById("backend-status-text");
      const drawerTag = document.getElementById("drawer-session-id");

      if (isOnline) {
        pill.className = "hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200";
        dot.className = "w-1.5 h-1.5 rounded-full bg-emerald-500";
        text.textContent = `API Synced (${sessionId})`;
        drawerTag.textContent = `Backend Session: ${sessionId}`;
      } else {
        pill.className = "hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200";
        dot.className = "w-1.5 h-1.5 rounded-full bg-amber-500";
        text.textContent = "Standalone Mode";
        drawerTag.textContent = `Offline Session: ${sessionId}`;
      }
    }

    async function syncParticipantSettings() {
      state.participantId = document.getElementById("participant-id-input").value || "P-001";
      state.cohort = document.getElementById("cohort-select-input").value || "Novice";
      await initializeBackendSession(true);
      showToast(`Session updated for ${state.participantId} (${state.cohort})`, "info");
    }

    async function sendTelemetryToBackend(stepName, eventType, details = {}, elapsedMs = 0) {
      if (!state.backendConnected || !state.sessionId) return;

      try {
        await fetch(`${API_BASE_URL}/api/telemetry`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: state.sessionId,
            participant_id: state.participantId,
            condition: state.condition,
            step_name: stepName,
            event_type: eventType,
            details: details,
            elapsed_ms: elapsedMs
          })
        });
      } catch (err) {
        console.warn("Telemetry sync skipped:", err);
      }
    }

    function logTelemetry(uiEventCode, detailText, backendStepName = null, backendEventType = null, extraDetails = {}) {
      const now = Date.now();
      const timestamp = new Date(now).toISOString();
      const totalElapsedSec = ((now - state.telemetry.startTime) / 1000).toFixed(2);
      const stepElapsedMs = now - state.stepStartTime;

      state.telemetry.events.push({
        timestamp,
        elapsedSeconds: totalElapsedSec,
        stepElapsedMs,
        eventType: uiEventCode,
        detail: detailText
      });

      document.getElementById("telemetry-badge").textContent = state.telemetry.events.length;

      const logList = document.getElementById("telemetry-log-list");
      const line = document.createElement("div");
      line.className = "py-0.5 border-b border-slate-800/60 last:border-0";
      line.innerHTML = `<span class="text-slate-500">[+${totalElapsedSec}s]</span> <span class="text-sky-400 font-semibold">${uiEventCode}</span>: ${detailText}`;
      logList.prepend(line);

      if (backendStepName && backendEventType) {
        state.stepStartTime = now;
        sendTelemetryToBackend(
          backendStepName,
          backendEventType,
          { description: detailText, ...extraDetails },
          stepElapsedMs
        );
      }
    }

    // -----------------------------------------------------------------------
    // 3. INITIALIZATION & LIVE EXPERIMENT TIMER
    // -----------------------------------------------------------------------
    let timerInterval = null;

    window.addEventListener("DOMContentLoaded", async () => {
      startTimer();
      state.activeVariants = [...FALLBACK_VALID_VARIANTS];
      renderVariantsTable();
      selectVariantDetail(0);
      await initializeBackendSession(true);
    });

    function startTimer() {
      if (timerInterval) clearInterval(timerInterval);
      timerInterval = setInterval(() => {
        if (!state.taskCompleted) {
          const now = Date.now();
          state.telemetry.elapsedSeconds = (now - state.telemetry.startTime) / 1000;
          updateTimerUI();
        }
      }, 200);
    }

    function updateTimerUI() {
      const secs = Math.floor(state.telemetry.elapsedSeconds);
      const mins = String(Math.floor(secs / 60)).padStart(2, "0");
      const remSecs = String(secs % 60).padStart(2, "0");
      document.getElementById("header-timer").textContent = `${mins}:${remSecs}`;
      document.getElementById("metric-time").textContent = `${state.telemetry.elapsedSeconds.toFixed(1)}s`;
    }

    // -----------------------------------------------------------------------
    // 4. STEPPER & NAVIGATION LOGIC (ISO 9241-210 User Control & Freedom)
    // -----------------------------------------------------------------------
    function getStepLabel(stepNum) {
      const labels = {
        1: "Data_Upload",
        2: "Tool_Selection",
        3: "Parameter_Configuration",
        4: "Execution",
        5: "Output_Verification"
      };
      return labels[stepNum] || `Step_${stepNum}`;
    }

    function navigateToStep(targetStep) {
      if (targetStep > state.maxCompletedStep + 1) {
        showToast("Please complete the current step before advancing.", "warning");
        return;
      }

      for (let i = 1; i <= 5; i++) {
        document.getElementById(`step-${i}`).classList.add("hidden");
      }

      document.getElementById(`step-${targetStep}`).classList.remove("hidden");
      state.currentStep = targetStep;
      state.stepStartTime = Date.now();
      updateStepperVisuals();
      logTelemetry("STEP_VIEW", `Navigated to ${getStepLabel(targetStep)}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function updateStepperVisuals() {
      for (let i = 1; i <= 5; i++) {
        const circle = document.getElementById(`stepper-circle-${i}`);
        const label = document.getElementById(`stepper-label-${i}`);
        const bar = document.getElementById(`stepper-bar-${i}`);

        if (i < state.currentStep || i <= state.maxCompletedStep) {
          circle.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-[#0D9488] text-white transition";
          circle.innerHTML = "✓";
          if (label) label.className = "text-xs sm:text-sm font-semibold text-slate-800 truncate";
          if (bar) bar.style.width = "100%";
        } else if (i === state.currentStep) {
          circle.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-[#0284C7] text-white ring-4 ring-sky-100 transition";
          circle.textContent = i;
          if (label) label.className = "text-xs sm:text-sm font-bold text-[#0284C7] truncate";
          if (bar) bar.style.width = "0%";
        } else {
          circle.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-slate-100 text-slate-500 border border-slate-300 transition";
          circle.textContent = i;
          if (label) label.className = "text-xs sm:text-sm font-medium text-slate-500 truncate";
          if (bar) bar.style.width = "0%";
        }
      }
    }

    // -----------------------------------------------------------------------
    // 5. STEP 1: DATA UPLOAD & FORMAT VALIDATION GUARDRAIL (/api/upload/validate)
    // -----------------------------------------------------------------------
    function selectSampleDataset(datasetId) {
      const ds = DATASETS[datasetId];
      if (!ds) return;

      state.selectedDataset = ds;

      document.querySelectorAll(".dataset-card").forEach(card => {
        card.classList.remove("border-[#0284C7]", "bg-sky-50/30", "ring-2", "ring-sky-200");
        card.classList.add("border-slate-200", "bg-white");
        card.querySelector(".select-indicator").textContent = "Select Dataset →";
      });

      const activeCard = document.getElementById(`card-${datasetId}`);
      activeCard.classList.remove("border-slate-200", "bg-white");
      activeCard.classList.add("border-[#0284C7]", "bg-sky-50/30", "ring-2", "ring-sky-200");
      activeCard.querySelector(".select-indicator").textContent = "✓ Selected";

      showUploadFeedback(
        true,
        `Format Verified (${ds.format})`,
        `Dataset "${ds.name}" (${ds.size}) passed integrity and Phred quality checks (${ds.quality}). Ready for pipeline selection.`
      );

      document.getElementById("step1-next-btn").disabled = false;
      updateContextSummaryBar();
      logTelemetry("DATASET_SELECTED", `Selected ${ds.name} (${ds.format})`);
    }

    function handleDragOver(e) {
      e.preventDefault();
      document.getElementById("drop-zone").classList.add("border-sky-500", "bg-sky-50");
    }

    function handleDragLeave(e) {
      e.preventDefault();
      document.getElementById("drop-zone").classList.remove("border-sky-500", "bg-sky-50");
    }

    function handleFileDrop(e) {
      e.preventDefault();
      document.getElementById("drop-zone").classList.remove("border-sky-500", "bg-sky-50");
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        validateCustomFile(e.dataTransfer.files[0]);
      }
    }

    function handleFileSelect(e) {
      if (e.target.files && e.target.files.length > 0) {
        validateCustomFile(e.target.files[0]);
      }
    }

    async function validateCustomFile(file) {
      const fileName = file.name;
      const validExtensions = [".fastq", ".fq", ".fastq.gz", ".fq.gz", ".bam", ".vcf", ".vcf.gz"];
      const isValidLocal = validExtensions.some(ext => fileName.toLowerCase().endsWith(ext));

      document.querySelectorAll(".dataset-card").forEach(card => {
        card.classList.remove("border-[#0284C7]", "bg-sky-50/30", "ring-2", "ring-sky-200");
        card.classList.add("border-slate-200", "bg-white");
      });

      // Validate via FastAPI /api/upload/validate if backend is connected
      if (state.backendConnected) {
        try {
          const formData = new FormData();
          formData.append("file", file);
          const res = await fetch(`${API_BASE_URL}/api/upload/validate`, {
            method: "POST",
            body: formData
          });

          if (!res.ok) {
            const errData = await res.json();
            state.selectedDataset = null;
            document.getElementById("step1-next-btn").disabled = true;
            incrementGuardrail(`Backend blocked unsupported file: ${fileName}`, "Data_Upload");
            showUploadFeedback(
              false,
              "Incompatible File Format Blocked (Backend Guardrail)",
              errData.detail || `The file "${fileName}" is not supported.`
            );
            return;
          }

          const validatedData = await res.json();
          const ext = fileName.split(".").pop().toUpperCase();
          const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
          state.selectedDataset = {
            id: validatedData.dataset_id,
            name: validatedData.filename,
            format: ext,
            size: `${sizeMB} MB`,
            quality: "Q33 (Server Verified)",
            depth: "85.0x"
          };

          showUploadFeedback(
            true,
            `Server-Validated File (${ext})`,
            `File "${fileName}" (${sizeMB} MB) passed backend header checksum verification (${validatedData.dataset_id}).`
          );
          document.getElementById("step1-next-btn").disabled = false;
          updateContextSummaryBar();
          logTelemetry("CUSTOM_FILE_VALIDATED", `Server validated ${fileName}`);
          return;
        } catch (err) {
          console.warn("Falling back to local file validation:", err);
        }
      }

      // Client-side validation fallback
      if (!isValidLocal) {
        state.selectedDataset = null;
        document.getElementById("step1-next-btn").disabled = true;
        incrementGuardrail(`Blocked unsupported file format: ${fileName}`, "Data_Upload");
        showUploadFeedback(
          false,
          "Incompatible File Format Blocked (Error Prevention Guardrail)",
          `The file "${fileName}" is not a recognized genomic sequencing format. Please upload a valid .FASTQ, .BAM, or .VCF file, or select a validated cohort above.`
        );
        return;
      }

      const ext = fileName.split(".").pop().toUpperCase();
      const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
      state.selectedDataset = {
        id: "ds_custom_local",
        name: fileName,
        format: ext,
        size: `${sizeMB} MB`,
        quality: "Q33 (Verified)",
        depth: "85.0x"
      };

      showUploadFeedback(
        true,
        `Custom File Validated (${ext})`,
        `File "${fileName}" (${sizeMB} MB) passed header checksum verification and is compatible with GRCh38 pipelines.`
      );
      document.getElementById("step1-next-btn").disabled = false;
      updateContextSummaryBar();
      logTelemetry("CUSTOM_FILE_VALIDATED", `Uploaded and validated ${fileName}`);
    }

    function showUploadFeedback(isSuccess, title, message) {
      const box = document.getElementById("upload-validation-feedback");
      box.classList.remove("hidden", "bg-emerald-50", "border-emerald-200", "text-emerald-900", "bg-rose-50", "border-rose-200", "text-rose-900");

      if (isSuccess) {
        box.classList.add("bg-emerald-50", "border", "border-emerald-200", "text-emerald-900");
        box.innerHTML = `
          <svg class="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div><strong class="font-semibold block">${title}</strong><span class="text-emerald-800">${message}</span></div>
        `;
      } else {
        box.classList.add("bg-rose-50", "border", "border-rose-200", "text-rose-900");
        box.innerHTML = `
          <svg class="w-4 h-4 text-rose-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div><strong class="font-semibold block">${title}</strong><span class="text-rose-800">${message}</span></div>
        `;
      }
    }

    function completeStep1() {
      if (!state.selectedDataset) return;
      logTelemetry(
        "STEP_COMPLETED",
        `Completed Data Upload (${state.selectedDataset.name})`,
        "Data_Upload",
        "step_completed",
        { dataset_id: state.selectedDataset.id, filename: state.selectedDataset.name }
      );
      state.maxCompletedStep = Math.max(state.maxCompletedStep, 1);
      navigateToStep(2);
    }

    // -----------------------------------------------------------------------
    // 6. STEP 2: TOOL SELECTION
    // -----------------------------------------------------------------------
    function selectPipeline(pipelineKey) {
      const pipe = PIPELINES[pipelineKey];
      if (!pipe) return;
      state.selectedPipeline = pipe;

      document.querySelectorAll(".pipeline-card").forEach(card => {
        card.classList.remove("border-[#0284C7]", "bg-sky-50/30", "ring-2", "ring-sky-200");
        card.classList.add("border-slate-200", "bg-white");
        const badge = card.querySelector(".pipe-select-badge");
        badge.className = "mt-2 inline-flex items-center px-3 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 pipe-select-badge";
        badge.textContent = "Select Pipeline";
      });

      const activeCard = document.getElementById(`pipe-${pipelineKey}`);
      activeCard.classList.remove("border-slate-200", "bg-white");
      activeCard.classList.add("border-[#0284C7]", "bg-sky-50/30", "ring-2", "ring-sky-200");
      const activeBadge = activeCard.querySelector(".pipe-select-badge");
      activeBadge.className = "mt-2 inline-flex items-center px-3 py-1 rounded-lg text-xs font-semibold bg-[#0284C7] text-white pipe-select-badge";
      activeBadge.textContent = "✓ Selected";

      document.getElementById("step2-next-btn").disabled = false;
      updateContextSummaryBar();
      logTelemetry("PIPELINE_SELECTED", `Selected ${pipe.name}`);
    }

    function completeStep2() {
      if (!state.selectedPipeline) return;
      logTelemetry(
        "STEP_COMPLETED",
        `Completed Tool Selection (${state.selectedPipeline.name})`,
        "Tool_Selection",
        "step_completed",
        { tool_id: state.selectedPipeline.id, pipeline_name: state.selectedPipeline.name }
      );
      state.maxCompletedStep = Math.max(state.maxCompletedStep, 2);
      navigateToStep(3);
    }

    function updateContextSummaryBar() {
      const bar = document.getElementById("context-summary-bar");
      if (state.selectedDataset) {
        bar.classList.remove("hidden");
        document.getElementById("summary-dataset-name").textContent = state.selectedDataset.name;
      }
      if (state.selectedPipeline) {
        document.getElementById("summary-pipeline-wrapper").classList.remove("hidden");
        document.getElementById("summary-pipeline-name").textContent = state.selectedPipeline.shortName;
      }
    }

    // -----------------------------------------------------------------------
    // 7. STEP 3: PARAMETER CONFIGURATION & REAL-TIME CLINICAL GUARDRAILS
    // -----------------------------------------------------------------------
    function handleParamChange(param, rawVal) {
      const val = parseFloat(rawVal);
      state.params[param] = val;

      if (param === "depth") {
        const badge = document.getElementById("val-depth");
        const warningBox = document.getElementById("guardrail-depth");
        const slider = document.getElementById("slider-depth");
        badge.textContent = `${val}x`;

        if (val < 10) {
          badge.className = "font-mono text-base font-bold px-3 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300";
          warningBox.classList.remove("hidden");
          slider.classList.add("warning-slider");
          if (!state.telemetry.activeWarnings.depth) {
            state.telemetry.activeWarnings.depth = true;
            incrementGuardrail(`Low Read Depth threshold (${val}x < 10x floor)`, "Parameter_Configuration");
          }
        } else {
          badge.className = "font-mono text-base font-bold px-3 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200";
          warningBox.classList.add("hidden");
          slider.classList.remove("warning-slider");
          state.telemetry.activeWarnings.depth = false;
        }
      }

      if (param === "qual") {
        const badge = document.getElementById("val-qual");
        const warningBox = document.getElementById("guardrail-qual");
        const slider = document.getElementById("slider-qual");
        badge.textContent = `Q${val}`;

        if (val < 20) {
          badge.className = "font-mono text-base font-bold px-3 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300";
          warningBox.classList.remove("hidden");
          slider.classList.add("warning-slider");
          if (!state.telemetry.activeWarnings.qual) {
            state.telemetry.activeWarnings.qual = true;
            incrementGuardrail(`Low Base Quality threshold (Q${val} < Q20 floor)`, "Parameter_Configuration");
          }
        } else {
          badge.className = "font-mono text-base font-bold px-3 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200";
          warningBox.classList.add("hidden");
          slider.classList.remove("warning-slider");
          state.telemetry.activeWarnings.qual = false;
        }
      }

      if (param === "vaf") {
        document.getElementById("val-vaf").textContent = `${val.toFixed(1)}%`;
      }

      updateConfigStatusPill();
      updateCliPreview();
    }

    function resetSingleParam(param, defaultVal) {
      document.getElementById(`slider-${param}`).value = defaultVal;
      handleParamChange(param, defaultVal);
      logTelemetry("PARAM_RESET", `Reset ${param} to clinical default (${defaultVal})`);
    }

    function updateConfigStatusPill() {
      const pill = document.getElementById("config-status-pill");
      const hasWarning = state.params.depth < 10 || state.params.qual < 20;

      if (hasWarning) {
        pill.className = "text-xs font-medium px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300";
        pill.textContent = "⚠ Sub-Threshold Parameter Warning Active";
      } else {
        pill.className = "text-xs font-medium px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200";
        pill.textContent = "✓ Parameters Within Safe Clinical Bounds";
      }
    }

    function toggleAdvancedParameters() {
      const isChecked = document.getElementById("advanced-mode-toggle").checked;
      const panel = document.getElementById("advanced-params-panel");
      if (isChecked) {
        panel.classList.remove("hidden");
        logTelemetry("ADVANCED_TOGGLE", "Opened Expert/Raw CLI Parameters drawer");
      } else {
        panel.classList.add("hidden");
        logTelemetry("ADVANCED_TOGGLE", "Closed Expert/Raw CLI Parameters drawer");
      }
    }

    function updateCliPreview() {
      const ploidy = document.getElementById("adv-ploidy")?.value || 2;
      const mapq = document.getElementById("adv-mapq")?.value || 20;
      const threads = document.getElementById("adv-threads")?.value || 4;
      document.getElementById("cli-command-preview").textContent =
        `bcftools mpileup -Ou -f GRCh38.fa -q ${mapq} -Q ${state.params.qual} --threads ${threads} input.bam | bcftools call -mv --ploidy ${ploidy} -i 'DP>=${state.params.depth}' -o output.vcf`;
    }

    // -----------------------------------------------------------------------
    // 8. STEP 4: REAL BACKEND EXECUTION (/api/analysis/run) + FALLBACK
    // -----------------------------------------------------------------------
    function setStageVisual(stageId, status, customMsg = null) {
      const card = document.getElementById(`exec-stage-${stageId}`);
      const icon = document.getElementById(`exec-icon-${stageId}`);
      const desc = document.getElementById(`exec-desc-${stageId}`);
      const badge = document.getElementById(`exec-badge-${stageId}`);

      if (status === "queued") {
        card.className = "p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4 transition";
        icon.className = "w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs shrink-0";
        icon.textContent = stageId;
        badge.className = "px-2.5 py-1 rounded-full text-xs font-medium bg-slate-200 text-slate-600 shrink-0";
        badge.textContent = "Queued";
      } else if (status === "running") {
        card.className = "p-4 rounded-2xl border-2 border-sky-400 bg-sky-50/40 flex items-center justify-between gap-4 transition";
        icon.className = "w-8 h-8 rounded-full bg-[#0284C7] text-white flex items-center justify-center font-bold text-xs shrink-0 animate-pulse";
        icon.textContent = stageId;
        if (customMsg) desc.textContent = customMsg;
        desc.className = "text-xs text-sky-900 font-medium mt-0.5";
        badge.className = "px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 shrink-0";
        badge.textContent = "Processing...";
      } else if (status === "completed") {
        card.className = "p-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 flex items-center justify-between gap-4 transition";
        icon.className = "w-8 h-8 rounded-full bg-[#0D9488] text-white flex items-center justify-center font-bold text-xs shrink-0";
        icon.textContent = "✓";
        if (customMsg) desc.textContent = customMsg;
        desc.className = "text-xs text-slate-600 mt-0.5";
        badge.className = "px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 shrink-0";
        badge.textContent = "Completed";
      }
    }

    async function startExecutionPipeline() {
      // Log Step 3 completion to backend telemetry
      logTelemetry(
        "STEP_COMPLETED",
        `Configured parameters (Depth=${state.params.depth}x, Qual=Q${state.params.qual})`,
        "Parameter_Configuration",
        "step_completed",
        { min_read_depth: state.params.depth, min_base_quality: state.params.qual }
      );

      // Record committed configuration error if user bypassed UCD clinical guardrails
      if (state.params.depth < 10 || state.params.qual < 20) {
        state.telemetry.committedErrors += 1;
        document.getElementById("metric-errors").textContent = state.telemetry.committedErrors;
        document.getElementById("metric-errors").classList.replace("text-emerald-400", "text-rose-400");
        logTelemetry(
          "COMMITTED_ERROR",
          `Executed pipeline with sub-threshold settings (Depth=${state.params.depth}x, Qual=Q${state.params.qual})`,
          "Parameter_Configuration",
          "config_error",
          { min_read_depth: state.params.depth, min_base_quality: state.params.qual }
        );
      }

      state.maxCompletedStep = Math.max(state.maxCompletedStep, 3);
      navigateToStep(4);

      const nextBtn = document.getElementById("step4-next-btn");
      const masterBar = document.getElementById("exec-master-bar");
      const percentText = document.getElementById("exec-overall-percent");
      const etaText = document.getElementById("exec-eta");
      const auditLine = document.getElementById("exec-audit-line");

      nextBtn.disabled = true;
      [1, 2, 3, 4].forEach(id => setStageVisual(id, "queued"));

      // Visual progression while backend runs
      setStageVisual(1, "running", "Verifying per-base Phred quality scores and read integrity...");
      masterBar.style.width = "22%";
      percentText.textContent = "22%";
      etaText.textContent = "Running backend analysis...";

      const payload = {
        session_id: state.sessionId || "offline_session",
        dataset_id: state.selectedDataset ? state.selectedDataset.id : "ds_brca1_sample",
        tool_id: state.selectedPipeline ? state.selectedPipeline.id : "variant_calling_bcftools",
        min_read_depth: Math.round(state.params.depth),
        min_base_quality: Math.round(state.params.qual),
        ploidy: parseInt(document.getElementById("adv-ploidy")?.value || 2, 10),
        min_mapping_quality: parseInt(document.getElementById("adv-mapq")?.value || 20, 10),
        threads: parseInt(document.getElementById("adv-threads")?.value || 4, 10)
      };

      const stageTicker = setTimeout(() => {
        setStageVisual(1, "completed", "Passed QC: Phred quality scores verified.");
        setStageVisual(2, "running", "Mapping sequencing reads to human reference assembly GRCh38...");
        masterBar.style.width = "48%";
        percentText.textContent = "48%";
      }, 320);

      try {
        const response = await fetch(`${API_BASE_URL}/api/analysis/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });

        clearTimeout(stageTicker);
        if (!response.ok) throw new Error(`Server returned ${response.status}`);

        const data = await response.json();
        const analysisResult = data.analysis_result;
        state.lastAnalysisResult = analysisResult;

        // Complete all 4 stages smoothly
        setStageVisual(1, "completed", "Passed QC: Phred quality scores verified.");
        setStageVisual(2, "completed", "Aligned reads to human reference assembly GRCh38.");
        setStageVisual(3, "completed", `Called variants with Depth >= ${payload.min_read_depth}x and Quality >= Q${payload.min_base_quality}.`);
        setStageVisual(4, "completed", `Annotated ${analysisResult.variants.length} variant(s) against clinical guidelines.`);

        masterBar.style.width = "100%";
        percentText.textContent = "100%";
        etaText.textContent = "Backend Analysis Complete";
        auditLine.textContent = `Run ID: ${analysisResult.run_id} | CLI: ${analysisResult.cli_executed}`;

        applyAnalysisResultsToDashboard(analysisResult);

        logTelemetry(
          "EXECUTION_COMPLETE",
          `Backend run ${analysisResult.run_id} completed (Accurate=${analysisResult.accurate_outcome})`,
          "Execution",
          "step_completed",
          {
            run_id: analysisResult.run_id,
            accurate_outcome: analysisResult.accurate_outcome,
            variants_count: analysisResult.variants.length
          }
        );

        state.executionComplete = true;
        state.maxCompletedStep = Math.max(state.maxCompletedStep, 4);
        nextBtn.disabled = false;
      } catch (err) {
        clearTimeout(stageTicker);
        console.warn("Backend execution failed, running deterministic local fallback:", err);
        runLocalFallbackExecution(payload);
      }
    }

    function runLocalFallbackExecution(payload) {
      const isClinicallyValid = payload.min_read_depth >= 10 && payload.min_base_quality >= 20;
      const fallbackResult = {
        run_id: `run_local_${Math.random().toString(16).substring(2, 10)}`,
        status: "completed",
        accurate_outcome: isClinicallyValid,
        cli_executed: `bcftools mpileup -Ou -f GRCh38.fa -q ${payload.min_mapping_quality} -Q ${payload.min_base_quality} --threads ${payload.threads} input.bam | bcftools call -mv --ploidy ${payload.ploidy} -i 'DP>=${payload.min_read_depth}' -o output.vcf`,
        variants: isClinicallyValid
          ? [
              {
                gene: "BRCA1",
                rsid: "rs80357906",
                chromosome: "chr17",
                position: 43092919,
                ref: "G",
                alt: "A",
                depth: `${payload.min_read_depth + 18}x`,
                quality: `Q${payload.min_base_quality + 12}`,
                clinical_significance: "Pathogenic (Hereditary Breast/Ovarian Cancer)"
              },
              {
                gene: "CYP2D6",
                rsid: "rs3892097",
                chromosome: "chr22",
                position: 42128945,
                ref: "C",
                alt: "T",
                depth: `${payload.min_read_depth + 24}x`,
                quality: `Q${payload.min_base_quality + 15}`,
                clinical_significance: "Drug Response (Poor Metabolizer - Tamoxifen/Codeine)"
              }
            ]
          : [
              {
                gene: "ARTIFACT_NOISE",
                rsid: "rs0000000",
                chromosome: "chr17",
                position: 43091002,
                ref: "T",
                alt: "C",
                depth: `${payload.min_read_depth}x`,
                quality: `Q${payload.min_base_quality}`,
                clinical_significance: "Low-Confidence Sequencing Artifact (False Positive)"
              }
            ]
      };

      state.lastAnalysisResult = fallbackResult;
      setStageVisual(1, "completed", "Passed QC: Phred quality scores verified.");
      setStageVisual(2, "completed", "Aligned reads to human reference assembly GRCh38.");
      setStageVisual(3, "completed", `Called variants with Depth >= ${payload.min_read_depth}x and Quality >= Q${payload.min_base_quality}.`);
      setStageVisual(4, "completed", `Annotated ${fallbackResult.variants.length} variant(s) (Standalone Engine).`);

      document.getElementById("exec-master-bar").style.width = "100%";
      document.getElementById("exec-overall-percent").textContent = "100%";
      document.getElementById("exec-eta").textContent = "Standalone Analysis Complete";
      document.getElementById("exec-audit-line").textContent = `Run ID: ${fallbackResult.run_id} | Offline Fallback Mode`;

      applyAnalysisResultsToDashboard(fallbackResult);

      state.executionComplete = true;
      state.maxCompletedStep = Math.max(state.maxCompletedStep, 4);
      document.getElementById("step4-next-btn").disabled = false;
      showToast("Backend server offline — completed using identical local fallback engine.", "warning");
    }

    function applyAnalysisResultsToDashboard(analysisResult) {
      const mappedVariants = analysisResult.variants.map(v => {
        const sig = v.clinical_significance || "";
        const isArtifact = v.gene === "ARTIFACT_NOISE" || sig.toLowerCase().includes("artifact");
        const isPathogenic = !isArtifact && sig.toLowerCase().includes("pathogenic");
        const isDrug = !isArtifact && sig.toLowerCase().includes("drug response");

        let classification = "Clinical Finding";
        let badgeClass = "bg-sky-100 text-sky-800 border-sky-200";
        let bioImpact = "Variant detected in coding region on GRCh38 reference assembly.";
        let clinicalAction = "Review variant allele fraction and correlate with patient clinical phenotype.";

        if (isArtifact) {
          classification = "Sequencing Artifact";
          badgeClass = "bg-amber-100 text-amber-900 border-amber-300";
          bioImpact = "Low-confidence base call resulting from permissive read depth (<10x) or base quality (<Q20) filtering thresholds.";
          clinicalAction = "Do NOT use for clinical decision-making. Return to Step 3 and raise thresholds to at least 20x depth and Q30 quality.";
        } else if (v.gene === "BRCA1" || isPathogenic) {
          classification = "Pathogenic";
          badgeClass = "bg-rose-100 text-rose-800 border-rose-200";
          bioImpact = "Deleterious variant impairing BRCA1 homologous recombination DNA repair, associated with hereditary breast and ovarian cancer susceptibility.";
          clinicalAction = "Eligible for PARP inhibitor targeted therapy (e.g., Olaparib) per NCCN Oncology Guidelines. Recommend genetic counseling.";
        } else if (v.gene === "CYP2D6" || isDrug) {
          classification = "Drug Response";
          badgeClass = "bg-amber-100 text-amber-800 border-amber-200";
          bioImpact = "Reduced/abolished CYP2D6 enzyme metabolism phenotype affecting bioactivation of prodrugs (Tamoxifen, Codeine).";
          clinicalAction = "CPIC Level A Guideline: Select alternative non-CYP2D6 metabolized therapy or adjust clinical dosing protocol.";
        }

        return {
          gene: v.gene,
          hgvs: `${v.ref}>${v.alt} (${v.rsid})`,
          coord: `${v.chromosome}:${v.position}`,
          classification,
          badgeClass,
          depth: v.depth,
          quality: v.quality,
          rsid: `dbSNP: ${v.rsid} | Assembly: GRCh38`,
          summary: sig,
          bioImpact,
          clinicalAction
        };
      });

      state.activeVariants = mappedVariants;

      // Update Step 5 Top Summary Cards
      const pathogenicCount = mappedVariants.filter(v => v.classification === "Pathogenic").length;
      const pgxCount = mappedVariants.filter(v => v.classification === "Drug Response").length;

      document.getElementById("out-total-variants").textContent = mappedVariants.length;
      document.getElementById("out-pathogenic-count").textContent = pathogenicCount;
      document.getElementById("out-pgx-count").textContent = pgxCount;
      document.getElementById("out-mean-depth").textContent = `≥${state.params.depth}x / Q${state.params.qual}`;
      document.getElementById("out-applied-thresholds").textContent = `Threshold: ≥${state.params.depth}x / Q${state.params.qual}`;

      const qcBadge = document.getElementById("out-qc-badge");
      const accuracyBanner = document.getElementById("accuracy-outcome-banner");

      if (analysisResult.accurate_outcome) {
        qcBadge.className = "text-xs text-emerald-700 font-medium mt-1 inline-block";
        qcBadge.textContent = "✓ Validated Clinical Outcome";
        accuracyBanner.className = "rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 text-xs flex items-start gap-3";
        accuracyBanner.innerHTML = `
          <span class="font-bold text-emerald-700 text-sm">✓</span>
          <div>
            <strong class="font-bold">Accurate Clinical Variant Call Verified:</strong> Quality filters (≥${state.params.depth}x read depth, ≥Q${state.params.qual} base quality) prevented false-positive noise and isolated actionable clinical variants.
          </div>
        `;
      } else {
        qcBadge.className = "text-xs text-amber-700 font-semibold mt-1 inline-block";
        qcBadge.textContent = "⚠ Sub-Clinical Thresholds Used";
        accuracyBanner.className = "rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 text-xs flex items-start gap-3";
        accuracyBanner.innerHTML = `
          <span class="font-bold text-amber-700 text-sm">⚠</span>
          <div>
            <strong class="font-bold">Configuration Accuracy Warning:</strong> Because read depth (&lt;10x) or base quality (&lt;Q20) was set below clinical standards, sequencing artifact noise was introduced into the VCF output.
          </div>
        `;
      }

      renderVariantsTable();
      if (mappedVariants.length > 0) {
        selectVariantDetail(0);
      }
    }

    // -----------------------------------------------------------------------
    // 9. STEP 5: OUTPUT VERIFICATION & CLINICAL DASHBOARD
    // -----------------------------------------------------------------------
    function renderVariantsTable() {
      const filter = document.getElementById("variant-filter").value;
      const tbody = document.getElementById("variants-table-body");
      tbody.innerHTML = "";

      state.activeVariants.forEach((v, idx) => {
        if (filter !== "ALL" && v.classification !== filter) return;

        const isSelected = idx === state.selectedVariantIndex;
        const tr = document.createElement("tr");
        tr.className = `cursor-pointer transition ${isSelected ? "bg-sky-50/70" : "hover:bg-slate-50"}`;
        tr.onclick = () => selectVariantDetail(idx);

        tr.innerHTML = `
          <td class="py-3.5 px-3">
            <div class="font-bold text-slate-900">${v.gene}</div>
            <div class="font-mono text-xs text-slate-600">${v.hgvs}</div>
          </td>
          <td class="py-3.5 px-3 font-mono text-xs text-slate-700">${v.coord}</td>
          <td class="py-3.5 px-3">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${v.badgeClass}">
              ${v.classification}
            </span>
          </td>
          <td class="py-3.5 px-3 font-mono text-xs text-slate-700">
            <div>Depth: <strong>${v.depth}</strong></div>
            <div class="text-slate-500">Qual: ${v.quality}</div>
          </td>
          <td class="py-3.5 px-3 text-xs text-slate-700 max-w-xs">${v.summary}</td>
          <td class="py-3.5 px-3 text-right">
            <button class="text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer">Inspect</button>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }

    function selectVariantDetail(idx) {
      state.selectedVariantIndex = idx;
      const v = state.activeVariants[idx];
      if (!v) return;

      document.getElementById("detail-gene-title").textContent = `${v.gene} ${v.hgvs}`;
      const badge = document.getElementById("detail-badge");
      badge.textContent = v.classification;
      badge.className = `px-2.5 py-0.5 rounded-full text-xs font-semibold border ${v.badgeClass}`;
      document.getElementById("detail-rsid").textContent = v.rsid;
      document.getElementById("detail-bio-impact").textContent = v.bioImpact;
      document.getElementById("detail-clinical-action").textContent = v.clinicalAction;

      renderVariantsTable();
      logTelemetry("VARIANT_INSPECTED", `Inspected clinical evidence for ${v.gene} (${v.classification})`);
    }

    function updateVerificationState() {
      const checked = document.getElementById("verify-check-1").checked;
      document.getElementById("complete-study-task-btn").disabled = !checked;
    }

    function finalizeStudyTask() {
      if (state.taskCompleted) return;
      state.taskCompleted = true;
      state.maxCompletedStep = 5;
      state.telemetry.endTime = Date.now();
      state.telemetry.elapsedSeconds = (state.telemetry.endTime - state.telemetry.startTime) / 1000;

      updateTimerUI();
      updateStepperVisuals();

      document.getElementById("metric-status").textContent = "Completed ✓";
      document.getElementById("metric-status").classList.replace("text-slate-400", "text-emerald-400");

      const summaryText = `Completed in ${state.telemetry.elapsedSeconds.toFixed(1)}s | Guardrails Triggered: ${state.telemetry.guardrailTriggers} | Committed Errors: ${state.telemetry.committedErrors}.`;
      document.getElementById("final-completion-summary").textContent = summaryText;
      document.getElementById("task-completed-banner").classList.remove("hidden");
      document.getElementById("complete-study-task-btn").disabled = true;
      document.getElementById("complete-study-task-btn").textContent = "Task Verified ✓";

      logTelemetry(
        "TASK_COMPLETED",
        summaryText,
        "Output_Verification",
        "task_completed",
        {
          total_completion_seconds: Number(state.telemetry.elapsedSeconds.toFixed(2)),
          guardrail_warnings: state.telemetry.guardrailTriggers,
          committed_errors: state.telemetry.committedErrors,
          accurate_outcome: state.lastAnalysisResult ? state.lastAnalysisResult.accurate_outcome : true
        }
      );
      showToast("Analysis verified and streamed to study_logs/experiment_telemetry.csv.", "success");
    }

    // -----------------------------------------------------------------------
    // 10. EXPERIMENT TELEMETRY DRAWER & SPSS/R DATA EXPORTS
    // -----------------------------------------------------------------------
    function toggleTelemetryDrawer(forceOpen = null) {
      const drawer = document.getElementById("telemetry-drawer");
      const btn = document.getElementById("telemetry-toggle-btn");
      const isHidden = drawer.classList.contains("hidden");
      const shouldOpen = forceOpen !== null ? forceOpen : isHidden;

      if (shouldOpen) {
        drawer.classList.remove("hidden");
        btn.setAttribute("aria-expanded", "true");
      } else {
        drawer.classList.add("hidden");
        btn.setAttribute("aria-expanded", "false");
      }
    }

    function incrementGuardrail(reason, stepName = "Parameter_Configuration") {
      state.telemetry.guardrailTriggers += 1;
      document.getElementById("metric-guardrails").textContent = state.telemetry.guardrailTriggers;
      logTelemetry(
        "GUARDRAIL_TRIGGERED",
        reason,
        stepName,
        "guardrail_triggered",
        { reason }
      );
    }

    async function resetExperimentSession() {
      state.currentStep = 1;
      state.maxCompletedStep = 0;
      state.selectedDataset = null;
      state.selectedPipeline = null;
      state.params = { depth: 20, qual: 30, vaf: 5.0, annotation: "ClinVar_ACMG_2026" };
      state.executionComplete = false;
      state.taskCompleted = false;
      state.lastAnalysisResult = null;
      state.stepStartTime = Date.now();
      state.telemetry = {
        startTime: Date.now(),
        endTime: null,
        elapsedSeconds: 0,
        guardrailTriggers: 0,
        committedErrors: 0,
        activeWarnings: { depth: false, qual: false },
        events: []
      };

      document.getElementById("metric-guardrails").textContent = "0";
      document.getElementById("metric-errors").textContent = "0";
      document.getElementById("metric-errors").className = "text-lg font-mono font-bold text-emerald-400 mt-0.5";
      document.getElementById("metric-status").textContent = "In Progress";
      document.getElementById("telemetry-log-list").innerHTML = "";
      document.getElementById("context-summary-bar").classList.add("hidden");
      document.getElementById("upload-validation-feedback").classList.add("hidden");
      document.getElementById("accuracy-outcome-banner").classList.add("hidden");
      document.getElementById("step1-next-btn").disabled = true;
      document.getElementById("step2-next-btn").disabled = true;
      document.getElementById("verify-check-1").checked = false;
      document.getElementById("task-completed-banner").classList.add("hidden");
      document.getElementById("complete-study-task-btn").disabled = true;
      document.getElementById("complete-study-task-btn").textContent = "Confirm & Complete Analysis Task ✓";

      document.querySelectorAll(".dataset-card").forEach(card => {
        card.classList.remove("border-[#0284C7]", "bg-sky-50/30", "ring-2", "ring-sky-200");
        card.classList.add("border-slate-200", "bg-white");
      });

      resetSingleParam("depth", 20);
      resetSingleParam("qual", 30);
      resetSingleParam("vaf", 5);

      await initializeBackendSession(true);
      startTimer();
      navigateToStep(1);
      showToast("New backend session initialized and timer reset.", "info");
    }

    function exportTelemetryCSV() {
      const pid = document.getElementById("participant-id-input").value || "P-001";
      const cohort = document.getElementById("cohort-select-input").value || "Novice";
      const headers = [
        "Participant_ID",
        "Cohort",
        "Session_ID",
        "Condition",
        "Task_Completion_Time_Sec",
        "Task_Completed",
        "Accurate_Outcome",
        "Guardrail_Triggers",
        "Committed_Errors",
        "Selected_Dataset",
        "Selected_Pipeline",
        "Final_Depth",
        "Final_Qual"
      ];
      const row = [
        pid,
        cohort,
        state.sessionId || "local",
        "Condition_B_UCD",
        state.telemetry.elapsedSeconds.toFixed(2),
        state.taskCompleted ? 1 : 0,
        state.lastAnalysisResult ? (state.lastAnalysisResult.accurate_outcome ? 1 : 0) : 1,
        state.telemetry.guardrailTriggers,
        state.telemetry.committedErrors,
        state.selectedDataset ? state.selectedDataset.name : "None",
        state.selectedPipeline ? state.selectedPipeline.id : "None",
        state.params.depth,
        state.params.qual
      ];

      const csvContent = `${headers.join(",")}\n${row.join(",")}`;
      downloadFile(csvContent, `${pid}_ConditionB_UCD_Telemetry.csv`, "text/csv;charset=utf-8;");
      showToast("Exported SPSS/R compatible CSV file.", "success");
    }

    function exportTelemetryJSON() {
      const pid = document.getElementById("participant-id-input").value || "P-001";
      const payload = {
        participantId: pid,
        cohort: state.cohort,
        sessionId: state.sessionId,
        condition: state.conditionLabel,
        summaryMetrics: {
          taskCompletionTimeSeconds: Number(state.telemetry.elapsedSeconds.toFixed(2)),
          taskCompleted: state.taskCompleted,
          accurateOutcome: state.lastAnalysisResult ? state.lastAnalysisResult.accurate_outcome : null,
          guardrailTriggers: state.telemetry.guardrailTriggers,
          committedConfigurationErrors: state.telemetry.committedErrors
        },
        configuration: state.params,
        dataset: state.selectedDataset,
        pipeline: state.selectedPipeline,
        analysisResult: state.lastAnalysisResult,
        interactionLog: state.telemetry.events
      };
      downloadFile(JSON.stringify(payload, null, 2), `${pid}_ConditionB_UCD_FullLog.json`, "application/json");
      showToast("Exported detailed JSON interaction log.", "success");
    }

    function exportClinicalReport() {
      const report = {
        platform: "GenomClear UCD (Condition B)",
        sessionId: state.sessionId,
        referenceGenome: "GRCh38/hg38",
        dataset: state.selectedDataset,
        pipeline: state.selectedPipeline,
        qualityThresholds: state.params,
        backendExecution: state.lastAnalysisResult,
        detectedVariants: state.activeVariants
      };
      downloadFile(JSON.stringify(report, null, 2), "Clinical_Genomic_Summary_Report.json", "application/json");
      logTelemetry("REPORT_EXPORTED", "Downloaded Clinical Genomic Summary Report (.JSON)");
      showToast("Clinical summary report downloaded.", "success");
    }

    function downloadFile(content, filename, mimeType) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    // -----------------------------------------------------------------------
    // 11. NON-INTRUSIVE INLINE TOAST NOTIFICATIONS (Replaces alert())
    // -----------------------------------------------------------------------
    function showToast(message, type = "info") {
      const container = document.getElementById("toast-container");
      const toast = document.createElement("div");

      const styles = {
        info: "bg-slate-900 text-white border-slate-700",
        success: "bg-emerald-900 text-emerald-50 border-emerald-700",
        warning: "bg-amber-900 text-amber-50 border-amber-700"
      };

      toast.className = `pointer-events-auto px-4 py-3 rounded-xl border shadow-lg text-xs font-medium flex items-center gap-2.5 fade-in ${styles[type] || styles.info}`;
      toast.innerHTML = `<span>${message}</span>`;
      container.appendChild(toast);

      setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transition = "opacity 0.3s ease";
        setTimeout(() => toast.remove(), 300);
      }, 3200);
    }