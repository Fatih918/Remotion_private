const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char]));
const formatDate = (value) => value ? new Date(value).toLocaleString() : "—";
const formatBytes = (value) => {
  if (!Number.isFinite(value) || value < 0) return "—";
  const units = ["B","KB","MB","GB","TB"];
  let amount = value;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) { amount /= 1024; unit += 1; }
  return `${amount.toFixed(unit >= 3 ? 2 : 1)} ${units[unit]}`;
};
async function api(path, options) {
  const response = await fetch(path, { headers: { "accept":"application/json", ...(options?.headers ?? {}) }, ...options });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "Request failed");
  return body;
}
function showError(error) {
  console.error(error);
  $("last-updated").textContent = error.message;
}
async function loadPresets() {
  const data = await api("/api/presets");
  const select = $("job-preset");
  const previous = select.value;
  select.innerHTML = data.items.length
    ? data.items.map((preset) => `<option value="${esc(preset.id)}">${esc(preset.name)} · ${preset.format.width}×${preset.format.height} · ${esc(preset.render.codec)}</option>`).join("")
    : '<option value="">No compatible preset found</option>';
  if (previous && data.items.some((preset) => preset.id === previous)) select.value = previous;
  $("create-job-submit").disabled = data.items.length === 0;
  if (!data.items.length) $("create-job-message").textContent = "Add a compatible MarketingVideo 720×1280, 30 FPS, MP4 preset in data/templates.";
}
async function createMarketingJob(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const keyFeatures = String(values.get("keyFeatures") ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const brief = {
    brandName: String(values.get("brandName") ?? "").trim(),
    productName: String(values.get("productName") ?? "").trim(),
    productDescription: String(values.get("productDescription") ?? "").trim(),
    targetAudience: String(values.get("targetAudience") ?? "").trim(),
    keyFeatures,
    tone: String(values.get("tone") ?? "professional"),
    objective: String(values.get("objective") ?? "awareness"),
    language: String(values.get("language") ?? "Indonesian").trim(),
  };
  const callToAction = String(values.get("callToAction") ?? "").trim();
  if (callToAction) brief.callToAction = callToAction;
  const assetRequirements = {};
  const assetKind = String(values.get("assetKind") ?? "image");
  const assetOrientation = String(values.get("assetOrientation") ?? "portrait");
  const licensePolicy = String(values.get("assetLicense") ?? "verified-only");
  for (const scene of ["hook", "problem", "solution", "benefits", "callToAction"]) {
    const category = String(values.get(scene + "Category") ?? "").trim();
    if (!category) continue;
    const requiredTags = String(values.get(scene + "Tags") ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);
    assetRequirements[scene] = { kind: assetKind, category, requiredTags, orientation: assetOrientation, licensePolicy };
  }
  const message = $("create-job-message");
  const button = $("create-job-submit");
  button.disabled = true;
  message.textContent = "Submitting job…";
  try {
    const result = await api("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "marketing-video",
        payload: {
          brief,
          presetId: String(values.get("presetId") ?? ""),
          ttsProvider: String(values.get("ttsProvider") ?? "edge"),
          ...(Object.keys(assetRequirements).length ? { assetRequirements } : {}),
        },
      }),
    });
    message.textContent = `Job ${result.job.id} queued successfully.`;
    form.reset();
    form.elements.language.value = "Indonesian";
    await refreshAll();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
async function createBulkMarketingJobs() {
  const message = $("bulk-job-message");
  const button = $("bulk-job-submit");
  const raw = $("bulk-briefs-json").value.trim();
  if (!raw) {
    message.textContent = "Paste a JSON array containing 1–50 marketing briefs.";
    return;
  }

  let briefs;
  try {
    briefs = JSON.parse(raw);
  } catch {
    message.textContent = "Invalid JSON. Check commas, quotation marks, and brackets.";
    return;
  }
  if (!Array.isArray(briefs) || briefs.length < 1 || briefs.length > 50) {
    message.textContent = "The JSON root must be an array containing between 1 and 50 briefs.";
    return;
  }

  const singleForm = $("create-job-form");
  const presetId = singleForm.elements.presetId.value;
  const ttsProvider = singleForm.elements.ttsProvider.value;
  if (!presetId) {
    message.textContent = "Select a compatible template preset in the Create marketing video form first.";
    return;
  }

  const localSchedule = $("bulk-run-at").value;
  let runAt;
  if (localSchedule) {
    const scheduledDate = new Date(localSchedule);
    if (!Number.isFinite(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      message.textContent = "Choose a valid future date and time, or leave scheduling empty.";
      return;
    }
    runAt = scheduledDate.toISOString();
  }

  button.disabled = true;
  message.textContent = `Validating and submitting ${briefs.length} job(s)…`;
  try {
    const result = await api("/api/jobs/bulk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jobs: briefs.map((brief) => ({
          type: "marketing-video",
          payload: { brief, presetId, ttsProvider },
        })),
        ...(runAt ? { runAt } : {}),
      }),
    });
    message.textContent = `Queued ${result.count} job(s) successfully. No partial submission was performed.`;
    await refreshAll();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

async function loadSystemStatus() {
  const data = await api("/api/system/status");
  const worker = data.worker;
  $("worker-status").textContent = worker.status;
  $("worker-status").className = `system-state ${esc(worker.status)}`;
  if (worker.heartbeat) {
    const ageSeconds = Math.floor((worker.heartbeatAgeMs ?? 0) / 1000);
    $("worker-meta").textContent = `ID ${worker.heartbeat.workerId} · PID ${worker.heartbeat.processId} · heartbeat ${ageSeconds}s ago`;
    $("worker-memory").textContent = formatBytes(worker.heartbeat.memory.rssBytes);
    $("worker-memory-meta").textContent = `Heap ${formatBytes(worker.heartbeat.memory.heapUsedBytes)}`;
  } else {
    $("worker-meta").textContent = worker.error ?? "No heartbeat file found. Start npm run worker.";
    $("worker-memory").textContent = "—";
    $("worker-memory-meta").textContent = "No worker telemetry";
  }
  $("system-memory").textContent = `${formatBytes(data.systemMemory.freeBytes)} free`;
  $("system-memory-meta").textContent = `${formatBytes(data.systemMemory.totalBytes)} total system RAM`;
  $("active-job-count").textContent = data.activeJobs.length;
  $("system-checked-at").textContent = `Checked ${formatDate(data.checkedAt)}`;
  $("system-status-message").textContent = worker.status === "stale"
    ? "Worker heartbeat is stale. Check the worker terminal; the process may have crashed or stopped responding."
    : worker.status === "not-running" || worker.status === "stopped"
      ? "Worker is not running. Start it with npm run worker to process queued jobs."
      : worker.status === "unavailable"
        ? `Worker heartbeat could not be read: ${worker.error}`
        : "Worker heartbeat is current. Telemetry refreshes every 10 seconds.";
  const storageGrid = $("storage-grid");
  storageGrid.innerHTML = data.storage.length ? data.storage.map((volume) => {
    if (volume.status !== "ok") {
      return `<article class="storage-card"><strong>${esc(volume.label)}</strong><p class="muted">Metrics unavailable</p><small>${esc(volume.error ?? "Filesystem could not be inspected.")}</small></article>`;
    }
    const percent = volume.totalBytes > 0 ? Math.max(0, Math.min(100, (volume.availableBytes / volume.totalBytes) * 100)) : 0;
    return `<article class="storage-card">
      <div class="storage-card-heading"><strong>${esc(volume.label)}</strong><span>${percent.toFixed(1)}% free</span></div>
      <div class="storage-track"><i style="width:${percent}%"></i></div>
      <p>${formatBytes(volume.availableBytes)} available of ${formatBytes(volume.totalBytes)}</p>
      <small>${esc(volume.path)}</small>
    </article>`;
  }).join("") : '<div class="empty">No storage paths configured.</div>';
  const activeBody = $("active-jobs-body");
  activeBody.innerHTML = data.activeJobs.length ? data.activeJobs.map((job) => `<tr>
    <td class="job-id">${esc(job.id.slice(0,8))}…</td>
    <td>${esc(job.type)}</td>
    <td>${job.progress}%</td>
    <td>${esc(job.workerId ?? "—")}</td>
    <td>${esc(formatDate(job.startedAt))}</td>
    <td>${esc(formatDate(job.leaseExpiresAt))}</td>
  </tr>`).join("") : '<tr><td colspan="6" class="empty">No active jobs.</td></tr>';
}

async function loadOverview() {
  const data = await api("/api/overview");
  for (const key of ["queued","processing","completed","failed"]) $(`count-${key}`).textContent = data.counts[key];
  $("last-updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
}
async function loadBatches() {
  const data = await api("/api/batches?limit=50");
  const body = $("batches-body");
  if (!data.items.length) {
    body.innerHTML = '<tr><td colspan="8" class="empty">No bulk batches submitted yet.</td></tr>';
    return;
  }
  body.innerHTML = data.items.map((batch) => `<tr>
    <td class="job-id">${esc(batch.id.slice(0, 8))}…</td>
    <td><span class="status ${esc(batch.status)}">${esc(batch.status)}</span></td>
    <td><span class="progress"><i style="width:${Math.max(0,Math.min(100,batch.progress))}%"></i></span>${batch.progress}%</td>
    <td>${batch.statusCounts.completed}/${batch.totalJobs}</td>
    <td>${batch.statusCounts.queued}</td>
    <td>${batch.statusCounts.processing}</td>
    <td>${batch.statusCounts.failed}</td>
    <td><button class="row-action" data-batch-id="${esc(batch.id)}">Details</button></td>
  </tr>`).join("");
  body.querySelectorAll("[data-batch-id]").forEach((button) => button.addEventListener("click", () => loadBatchDetail(button.dataset.batchId)));
}
async function loadBatchDetail(id) {
  const data = await api(`/api/batches/${encodeURIComponent(id)}`);
  const batch = data.batch;
  $("batch-detail-title").textContent = `Batch ${batch.id}`;
  const fields = [
    ["Status", batch.status], ["Progress", `${batch.progress}%`], ["Total jobs", batch.totalJobs],
    ["Completed", batch.statusCounts.completed], ["Queued", batch.statusCounts.queued],
    ["Processing", batch.statusCounts.processing], ["Failed", batch.statusCounts.failed],
    ["Cancelled", batch.statusCounts.cancelled], ["Created", formatDate(batch.createdAt)],
  ];
  const canCancel = data.items.some((job) => job.status === "queued" || (job.status === "processing" && !job.cancelRequested));
  $("batch-detail-meta").innerHTML = fields.map(([label,value]) => `<div class="meta-item"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("")
    + (canCancel ? '<button id="cancel-batch" class="button secondary" type="button">Cancel remaining jobs</button>' : "");
  $("batch-action-message").textContent = "";
  if ($("cancel-batch")) $("cancel-batch").addEventListener("click", async () => {
    if (!confirm("Cancel every queued job in this batch and request cancellation for active jobs? Completed and failed jobs will remain unchanged.")) return;
    const button = $("cancel-batch");
    button.disabled = true;
    try {
      const response = await api(`/api/batches/${encodeURIComponent(id)}/cancel`, { method: "POST" });
      const result = response.result;
      await refreshAll();
      await loadBatchDetail(id);
      $("batch-action-message").textContent = `Batch cancellation: ${result.cancelled} queued job(s) cancelled, ${result.requested} active cancellation request(s), ${result.alreadyRequested} already requested, ${result.alreadyFinished} already finished.`;
    } catch (error) {
      $("batch-action-message").textContent = `Batch cancellation failed: ${error.message}`;
      button.disabled = false;
    }
  });
  $("batch-jobs-body").innerHTML = data.items.map((job) => `<tr>
    <td class="job-id">${esc(job.id.slice(0,8))}…</td>
    <td><span class="status ${esc(job.status)}">${esc(job.status)}</span></td>
    <td>${job.progress}%</td><td>${job.attempts}/${job.maxAttempts}</td><td>${esc(job.error ?? "—")}</td>
  </tr>`).join("");
  $("batch-detail").classList.remove("hidden");
  $("batch-detail").scrollIntoView({ behavior:"smooth", block:"nearest" });
}
async function loadJobs() {
  const status = $("job-status").value;
  const data = await api(`/api/jobs?limit=100${status ? `&status=${encodeURIComponent(status)}` : ""}`);
  const body = $("jobs-body");
  if (!data.items.length) {
    body.innerHTML = '<tr><td colspan="7" class="empty">No jobs found in this filter.</td></tr>';
    return;
  }
  body.innerHTML = data.items.map((job) => `<tr>
    <td class="job-id">${esc(job.id.slice(0,8))}…</td>
    <td>${esc(job.type)}</td>
    <td><span class="status ${esc(job.status)}">${esc(job.status)}</span></td>
    <td><span class="progress"><i style="width:${Math.max(0,Math.min(100,job.progress))}%"></i></span>${job.progress}%</td>
    <td>${job.attempts}/${job.maxAttempts}</td>
    <td>${esc(formatDate(job.createdAt))}</td>
    <td><button class="row-action" data-job-id="${esc(job.id)}">Details</button></td>
  </tr>`).join("");
  body.querySelectorAll("[data-job-id]").forEach((button) => button.addEventListener("click", () => loadJobDetail(button.dataset.jobId)));
}
async function loadJobDetail(id) {
  const [jobResponse, logResponse] = await Promise.all([
    api("/api/jobs?limit=200"),
    api(`/api/jobs/${encodeURIComponent(id)}/logs`)
  ]);
  const job = jobResponse.items.find((item) => item.id === id);
  if (!job) throw new Error("Job not found in the current page.");
  $("detail-title").textContent = `${job.type} · ${job.id}`;
  const fields = [
    ["Status",job.status],["Progress",`${job.progress}%`],["Attempts",`${job.attempts} / ${job.maxAttempts}`],
    ["Created",formatDate(job.createdAt)],["Started",formatDate(job.startedAt)],["Finished",formatDate(job.completedAt)],
    ["Worker",job.workerId ?? "Not assigned"],["Next run",formatDate(job.nextRunAt)],["Error",job.error ?? "None"]
  ];
  $("detail-meta").innerHTML = fields.map(([label,value]) => `<div class="meta-item"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("");
  $("job-logs").textContent = logResponse.items.map((log) => `[${formatDate(log.createdAt)}] [${log.level.toUpperCase()}] ${log.message}`).join("\n") || "No logs recorded.";
  $("detail-actions").innerHTML = [
    ["queued","processing"].includes(job.status) ? '<button id="cancel-job" class="button secondary">Cancel job</button>' : "",
    job.status === "failed" ? '<button id="retry-job" class="button primary">Retry failed job</button>' : "",
  ].join("");
  if ($("cancel-job")) $("cancel-job").addEventListener("click", async () => {
    if (!confirm("Cancel this job? Active workers must cooperate with cancellation.")) return;
    await api(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method:"POST" });
    await refreshAll();
    await loadJobDetail(id);
  });
  if ($("retry-job")) $("retry-job").addEventListener("click", async () => {
    if (!confirm("Retry this failed job? Its attempt counter will reset and it will return to the queue.")) return;
    try {
      await api(`/api/jobs/${encodeURIComponent(id)}/retry`, { method:"POST" });
      await refreshAll();
      await loadJobDetail(id);
    } catch (error) {
      $("job-logs").textContent += `\\nRetry failed: ${error.message}`;
    }
  });
  $("job-detail").classList.remove("hidden");
  $("job-detail").scrollIntoView({ behavior:"smooth", block:"nearest" });
}
async function loadAssetInbox() {
  const message = $("asset-import-message");
  const button = $("scan-assets-button");
  button.disabled = true;
  message.textContent = "Scanning configured import inbox…";
  try {
    const data = await api("/api/assets/inbox");
    message.textContent = `${data.items.length} supported file(s) found in ${data.root}`;
    $("asset-inbox-list").innerHTML = data.items.length ? data.items.map((item) => `<article class="inbox-row">
      <div><strong>${esc(item.fileName)}</strong><p>${esc(item.relativeSourcePath)} · ${esc(item.kind)} · ${(item.fileSizeBytes / 1048576).toFixed(2)} MB</p></div>
      <button class="button secondary" type="button" data-import-asset="${esc(item.relativeSourcePath)}">Import</button>
    </article>`).join("") : '<div class="empty">No supported media files found. Copy images, video, or audio into the inbox folder.</div>';
    $("asset-inbox-list").querySelectorAll("[data-import-asset]").forEach((itemButton) => {
      itemButton.addEventListener("click", () => importInboxAsset(itemButton.dataset.importAsset, itemButton));
    });
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
async function importInboxAsset(relativeSourcePath, button) {
  const message = $("asset-import-message");
  const category = $("asset-import-category").value.trim();
  const tags = $("asset-import-tags").value.split(",").map((tag) => tag.trim()).filter(Boolean);
  const licenseStatus = $("asset-import-license").value;
  const licenseName = $("asset-import-license-name").value.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category)) {
    message.textContent = "Category must use lowercase kebab-case (e.g. product-demo).";
    return;
  }
  if (tags.some((tag) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag))) {
    message.textContent = "Every tag must use lowercase kebab-case.";
    return;
  }
  if (licenseStatus === "verified" && !licenseName) {
    message.textContent = "Provide a license or ownership label before marking an asset verified.";
    return;
  }
  button.disabled = true;
  message.textContent = `Importing ${relativeSourcePath}…`;
  try {
    const result = await api("/api/assets/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        relativeSourcePath, category, tags, licenseStatus,
        ...(licenseName ? { licenseName } : {}),
        ...($("asset-import-license-url").value.trim() ? { licenseUrl: $("asset-import-license-url").value.trim() } : {}),
        ...($("asset-import-attribution").value.trim() ? { attributionText: $("asset-import-attribution").value.trim() } : {}),
      }),
    });
    message.textContent = `Imported ${result.asset.fileName} as ${result.asset.id}. Run metadata processing to detect dimensions and duration.`;
    await Promise.all([loadAssets(), loadAssetInbox()]);
  } catch (error) {
    message.textContent = error.message;
    button.disabled = false;
  }
}
async function processAssetMetadata(id, button) {
  button.disabled = true;
  button.textContent = "Processing…";
  try {
    await api(`/api/assets/${encodeURIComponent(id)}/process`, { method: "POST" });
    await loadAssets();
  } catch (error) {
    $("asset-import-message").textContent = error.message;
    button.disabled = false;
    button.textContent = "Process metadata";
  }
}
async function loadAssets() {
  const query = $("asset-query").value.trim();
  const kind = $("asset-kind").value;
  const params = new URLSearchParams({ limit:"60" });
  if (query) params.set("query",query);
  if (kind) params.set("kind",kind);
  const data = await api(`/api/assets?${params}`);
  $("asset-total").textContent = `${data.total} assets`;
  $("assets-grid").innerHTML = data.items.length ? data.items.map((asset) => `<article class="asset-card">
    ${asset.thumbnailPath ? `<img class="asset-thumbnail" src="/api/assets/${encodeURIComponent(asset.id)}/thumbnail" alt="" loading="lazy" />` : ""}
    <strong>${esc(asset.fileName)}</strong>
    <p>${esc(asset.kind)} · ${esc(asset.category)} · ${(asset.fileSizeBytes/1048576).toFixed(2)} MB</p>
    <div class="asset-tags">${asset.tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>
    <div class="license">License: ${esc(asset.license.status)} · State: ${esc(asset.state)}</div>
    <div class="license">Media: ${asset.media.width && asset.media.height ? `${asset.media.width}×${asset.media.height}` : "Dimensions not processed"} · ${asset.media.durationSeconds ? `${asset.media.durationSeconds.toFixed(1)}s` : "No duration"}</div>
    <button class="row-action" type="button" data-process-asset="${esc(asset.id)}">Process metadata</button>
  </article>`).join("") : '<div class="empty">No assets match this search.</div>';
  $("assets-grid").querySelectorAll("[data-process-asset]").forEach((button) => {
    button.addEventListener("click", () => processAssetMetadata(button.dataset.processAsset, button));
  });
}
let outputOffset = 0;
const OUTPUT_PAGE_SIZE = 30;
async function verifyOutput(id, button) {
  button.disabled = true;
  button.textContent = "Verifying…";
  try {
    const result = await api(`/api/outputs/${encodeURIComponent(id)}/verify`, { method: "POST" });
    $( "outputs-message" ).textContent = result.valid
      ? `Integrity verified for output ${id.slice(0, 8)}.`
      : `Integrity check failed for output ${id.slice(0, 8)}. Do not distribute this file.`;
    button.textContent = result.valid ? "Verified" : "Integrity failed";
  } catch (error) {
    $( "outputs-message" ).textContent = error.message;
    button.disabled = false;
    button.textContent = "Verify integrity";
  }
}
async function loadOutputs(reset = true) {
  if (reset) outputOffset = 0;
  const button = $("outputs-refresh");
  button.disabled = true;
  try {
    const data = await api(`/api/outputs?limit=${OUTPUT_PAGE_SIZE}&offset=${outputOffset}`);
    const grid = $("outputs-grid");
    const cards = data.items.map((output) => {
      const previewable = ["video/mp4", "video/webm"].includes(output.mimeType);
      const preview = previewable
        ? `<video class="output-preview" controls preload="metadata" src="/api/outputs/${encodeURIComponent(output.id)}/file"></video>`
        : `<div class="output-preview-placeholder">Preview unavailable for ${esc(output.mimeType)}</div>`;
      return `<article class="output-card">
        ${preview}
        <div class="output-card-body">
          <strong>${esc(output.fileName)}</strong>
          <p>${esc(output.presetId)} · ${(output.fileSizeBytes / 1048576).toFixed(1)} MB</p>
          <div class="license">QC: ${esc(output.qcStatus)} · Created: ${esc(formatDate(output.createdAt))}</div>
          <div class="output-id">Job: ${esc(output.jobId)}</div>
          <div class="output-actions">
            <a class="button secondary" href="/api/outputs/${encodeURIComponent(output.id)}/file" download="${esc(output.fileName)}">Download</a>
            <button class="button secondary" type="button" data-verify-output="${esc(output.id)}">Verify integrity</button>
          </div>
        </div>
      </article>`;
    });
    if (reset) grid.innerHTML = cards.length ? cards.join("") : '<div class="empty">No production outputs yet. Completed jobs will appear here.</div>';
    else if (cards.length) grid.insertAdjacentHTML("beforeend", cards.join(""));
    $("output-total").textContent = `${outputOffset + data.items.length}${data.hasMore ? "+" : ""} outputs loaded`;
    $("outputs-more").classList.toggle("hidden", !data.hasMore);
    $("outputs-more").disabled = false;
    grid.querySelectorAll("[data-verify-output]").forEach((verifyButton) => {
      verifyButton.addEventListener("click", () => verifyOutput(verifyButton.dataset.verifyOutput, verifyButton));
    });
    if (!reset) $("outputs-message").textContent = "Additional outputs loaded.";
  } catch (error) {
    $("outputs-message").textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
async function loadPreflight() {
  const button = $("preflight-refresh");
  const summary = $("preflight-summary");
  const grid = $("preflight-checks");
  button.disabled = true;
  summary.textContent = "Checking local dependencies and provider configuration…";
  try {
    const report = await api("/api/system/preflight");
    summary.textContent = `${report.status.replaceAll("-", " ")} · ${report.summary.ready} ready · ${report.summary.blocked} blocked · ${report.summary.warning} warnings · ${report.summary.notConfigured} not configured · checked ${formatDate(report.checkedAt)}`;
    summary.className = `preflight-summary ${esc(report.status)}`;
    grid.innerHTML = report.checks.map((item) => `<article class="preflight-card ${esc(item.status)}">
      <div><strong>${esc(item.label)}</strong><span class="preflight-state">${esc(item.status.replaceAll("-", " "))}</span></div>
      <p>${esc(item.message)}</p>
    </article>`).join("");
  } catch (error) {
    summary.textContent = `Preflight failed: ${error.message}`;
    grid.innerHTML = "";
  } finally {
    button.disabled = false;
  }
}

async function refreshAll() {
  try { await Promise.all([loadSystemStatus(),loadOverview(),loadJobs(),loadBatches(),loadAssets(),loadOutputs()]); }
  catch (error) { showError(error); }
}
$("create-job-form").addEventListener("submit",createMarketingJob);
$("bulk-job-submit").addEventListener("click",createBulkMarketingJobs);
$("refresh-button").addEventListener("click",refreshAll);
$("preflight-refresh").addEventListener("click",loadPreflight);
$("jobs-refresh").addEventListener("click",loadJobs);
$("batches-refresh").addEventListener("click",loadBatches);
$("close-batch-detail").addEventListener("click",() => $("batch-detail").classList.add("hidden"));
$("job-status").addEventListener("change",loadJobs);
$("assets-refresh").addEventListener("click",loadAssets);
$("scan-assets-button").addEventListener("click",loadAssetInbox);
$("asset-kind").addEventListener("change",loadAssets);
$("asset-query").addEventListener("keydown",(event) => { if(event.key==="Enter") loadAssets(); });
$("close-detail").addEventListener("click",() => $("job-detail").classList.add("hidden"));
$("outputs-refresh").addEventListener("click",() => loadOutputs());
$("outputs-more").addEventListener("click",() => { outputOffset += OUTPUT_PAGE_SIZE; loadOutputs(false); });
refreshAll();
loadAssetInbox();
loadPresets().catch(showError);
setInterval(refreshAll,10000);
