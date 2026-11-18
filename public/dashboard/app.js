const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char]));
const formatDate = (value) => value ? new Date(value).toLocaleString() : "—";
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
async function loadOverview() {
  const data = await api("/api/overview");
  for (const key of ["queued","processing","completed","failed"]) $(`count-${key}`).textContent = data.counts[key];
  $("last-updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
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
  $("detail-actions").innerHTML = ["queued","processing"].includes(job.status)
    ? '<button id="cancel-job" class="button secondary">Cancel job</button>' : "";
  if ($("cancel-job")) $("cancel-job").addEventListener("click", async () => {
    if (!confirm("Cancel this job? Active workers must cooperate with cancellation.")) return;
    await api(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method:"POST" });
    await refreshAll();
    await loadJobDetail(id);
  });
  $("job-detail").classList.remove("hidden");
  $("job-detail").scrollIntoView({ behavior:"smooth", block:"nearest" });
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
    <strong>${esc(asset.fileName)}</strong>
    <p>${esc(asset.kind)} · ${esc(asset.category)} · ${(asset.fileSizeBytes/1048576).toFixed(2)} MB</p>
    <div class="asset-tags">${asset.tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>
    <div class="license">License: ${esc(asset.license.status)} · State: ${esc(asset.state)}</div>
  </article>`).join("") : '<div class="empty">No assets match this search.</div>';
}
async function refreshAll() {
  try { await Promise.all([loadOverview(),loadJobs(),loadAssets()]); }
  catch (error) { showError(error); }
}
$("create-job-form").addEventListener("submit",createMarketingJob);
$("refresh-button").addEventListener("click",refreshAll);
$("jobs-refresh").addEventListener("click",loadJobs);
$("job-status").addEventListener("change",loadJobs);
$("assets-refresh").addEventListener("click",loadAssets);
$("asset-kind").addEventListener("change",loadAssets);
$("asset-query").addEventListener("keydown",(event) => { if(event.key==="Enter") loadAssets(); });
$("close-detail").addEventListener("click",() => $("job-detail").classList.add("hidden"));
refreshAll();
loadPresets().catch(showError);
setInterval(refreshAll,10000);
