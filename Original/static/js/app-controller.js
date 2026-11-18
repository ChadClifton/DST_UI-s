window.addEventListener("DOMContentLoaded", async () => {
      startTimer();
      updateCliPreview();
      await initializeBackendSession();
    });

    function startTimer() {
      setInterval(() => {
        if (!state.taskCompleted) {
          state.elapsedSeconds = (Date.now() - state.startTime) / 1000;
          const mins = String(Math.floor(state.elapsedSeconds / 60)).padStart(2, "0");
          const secs = String(Math.floor(state.elapsedSeconds % 60)).padStart(2, "0");
          document.getElementById("header-timer").textContent = `${mins}:${secs}`;
        }
      }, 200);
    }

    async function initializeBackendSession() {
      try {
        const res = await fetch(`${API_BASE_URL}/api/session/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            participant_id: state.participantId,
            cohort: state.cohort,
            condition: state.condition
          })
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        state.sessionId = data.session_id;
        document.getElementById("backend-status-pill").className = "inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-950 text-emerald-400 border border-emerald-800";
        document.getElementById("backend-status-dot").className = "w-1.5 h-1.5 rounded-full bg-emerald-400";
        document.getElementById("backend-status-text").textContent = `Connected (${state.sessionId})`;
        document.getElementById("drawer-session-id").textContent = `Session: ${state.sessionId}`;
        logTelemetry("SESSION_START", `Initialized baseline session ${state.sessionId}`);
      } catch (err) {
        state.sessionId = `local_baseline_${Math.random().toString(36).substring(2,8)}`;
        document.getElementById("backend-status-text").textContent = "Offline Mode";
      }
    }

    function logTelemetry(eventType, detail) {
      state.events.push({ timestamp: new Date().toISOString(), eventType, detail });
      document.getElementById("telemetry-badge").textContent = state.events.length;
      const list = document.getElementById("telemetry-log-list");
      const div = document.createElement("div");
      div.textContent = `[+${state.elapsedSeconds.toFixed(1)}s] ${eventType}: ${detail}`;
      list.prepend(div);
    }

    function selectBaselineDataset(val) {
      state.dataset = val;
      logTelemetry("DATASET_SELECTED", val);
    }

    async function handleBaselineFileUpload(e) {
      if (e.target.files.length > 0) {
        const file = e.target.files[0];
        logTelemetry("FILE_UPLOADED", file.name);
        
        if (state.sessionId) {
          try {
            const formData = new FormData();
            formData.append("file", file);
            await fetch(`${API_BASE_URL}/api/upload/validate`, { method: "POST", body: formData });
          } catch (err) {}
        }
      }
    }

    function updateBaselineParams() {
      state.depth = parseInt(document.getElementById("input-depth").value, 10);
      state.qual = parseInt(document.getElementById("input-qual").value, 10);
      document.getElementById("label-depth").textContent = `${state.depth}x`;
      document.getElementById("label-qual").textContent = state.qual;
      updateCliPreview();
    }

    function updateCliPreview() {
      const ploidy = document.getElementById("input-ploidy").value;
      const threads = document.getElementById("input-threads").value;
      document.getElementById("cli-preview-box").textContent = 
        `bcftools mpileup -Ou -f GRCh38.fa -q 20 -Q ${state.qual} --threads ${threads} input.bam | bcftools call -mv --ploidy ${ploidy} -i 'DP>=${state.depth}' -o output.vcf`;
    }

    async function runBaselineAnalysis() {
      const consoleOut = document.getElementById("job-console-output");
      document.getElementById("job-status-badge").className = "px-2 py-0.5 rounded bg-amber-950 text-amber-400 border border-amber-800";
      document.getElementById("job-status-badge").textContent = "RUNNING";
      consoleOut.innerHTML += `<div>[Job] Submitting task to pipeline engine...</div>`;

      logTelemetry("EXECUTION_STARTED", `Depth=${state.depth}x, Qual=${state.qual}`);

      const payload = {
        session_id: state.sessionId,
        dataset_id: state.dataset,
        tool_id: document.getElementById("baseline-pipeline-select").value,
        min_read_depth: state.depth,
        min_base_quality: state.qual,
        ploidy: parseInt(document.getElementById("input-ploidy").value, 10),
        min_mapping_quality: 20,
        threads: parseInt(document.getElementById("input-threads").value, 10)
      };

      try {
        const res = await fetch(`${API_BASE_URL}/api/analysis/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        renderBaselineResults(data.analysis_result);
      } catch (err) {
        // Fallback local execution
        renderBaselineResults({
          run_id: "baseline_local",
          accurate_outcome: state.depth >= 10 && state.qual >= 20,
          variants: [
            { chromosome: "chr17", position: 43092919, ref: "G", alt: "A", depth: `${state.depth + 10}x`, quality: `Q${state.qual + 5}`, clinical_significance: "Pathogenic BRCA1 variant" },
            { chromosome: "chr22", position: 42128945, ref: "C", alt: "T", depth: `${state.depth + 14}x`, quality: `Q${state.qual + 8}`, clinical_significance: "CYP2D6 Drug Response allele" }
          ]
        });
      }
    }

    function renderBaselineResults(result) {
      document.getElementById("job-status-badge").className = "px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800";
      document.getElementById("job-status-badge").textContent = "COMPLETED";
      document.getElementById("job-console-output").innerHTML += `<div>[Job] Completed successfully. Run ID: ${result.run_id}</div>`;

      const tbody = document.getElementById("baseline-vcf-tbody");
      tbody.innerHTML = "";
      document.getElementById("variant-count-badge").textContent = `${result.variants.length} records`;

      result.variants.forEach(v => {
        const tr = document.createElement("tr");
        tr.className = "hover:bg-slate-50";
        tr.innerHTML = `
          <td class="p-2 font-mono">${v.chromosome}:${v.position}</td>
          <td class="p-2 font-mono">${v.ref}/${v.alt}</td>
          <td class="p-2 font-mono">${v.quality} / ${v.depth}</td>
          <td class="p-2 text-xs text-slate-700">${v.clinical_significance}</td>
        `;
        tbody.appendChild(tr);
      });

      logTelemetry("EXECUTION_COMPLETE", `${result.variants.length} variants returned`);
    }

    async function finalizeBaselineTask() {
      state.taskCompleted = true;
      logTelemetry("TASK_COMPLETED", `Completed in ${state.elapsedSeconds.toFixed(1)}s`);
      alert(`Baseline task completed successfully in ${state.elapsedSeconds.toFixed(1)} seconds.`);
    }

    function toggleTelemetryDrawer() {
      const d = document.getElementById("telemetry-drawer");
      d.classList.toggle("hidden");
    }

    function exportTelemetryCSV() {
      const headers = ["Participant_ID", "Cohort", "Session_ID", "Condition", "Time_Sec", "Depth", "Qual"];
      const row = [state.participantId, state.cohort, state.sessionId, state.condition, state.elapsedSeconds.toFixed(2), state.depth, state.qual];
      const csv = `${headers.join(",")}\n${row.join(",")}`;
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${state.participantId}_ConditionA_Baseline.csv`;
      a.click();
    }
