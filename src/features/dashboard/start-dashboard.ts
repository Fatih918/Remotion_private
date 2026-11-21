import { resolve } from "node:path";
import { SqliteBatchJobQueue } from "../batch/SqliteBatchJobQueue";
import { FileAssetCatalogRepository } from "../assets/FileAssetCatalogRepository";
import { FileTemplatePresetRepository } from "../templates/FileTemplatePresetRepository";
import { ProductionOutputManager } from "../outputs/ProductionOutputManager";
import { createProductionDashboardServer } from "./server";

const port = Number(process.env.DASHBOARD_PORT ?? 4173);
if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) {
  throw new Error("DASHBOARD_PORT must be an integer between 1 and 65535.");
}

const queuePath = process.env.BATCH_QUEUE_DB ?? "data/batch-jobs.sqlite";
const catalogPath = process.env.ASSET_CATALOG_DIR ?? "data/assets/catalog";
const assetInboxPath = process.env.ASSET_INBOX_DIR ?? "data/assets/inbox";
const assetRoot = process.env.ASSET_ROOT ?? "data/assets/library";
const thumbnailRoot = process.env.ASSET_THUMBNAIL_DIR ?? "public/asset-thumbnails";
const presetPath = process.env.TEMPLATE_PRESET_DIR ?? "data/templates";
const outputPath = process.env.PRODUCTION_OUTPUT_DIR ?? "data/outputs";
const workspacePath = process.env.BATCH_WORKSPACE_DIR ?? "out/batch-jobs";
const publicPath = process.env.PUBLIC_DIR ?? "public";
const workerStatusFile = process.env.BATCH_WORKER_STATUS_FILE ?? "data/worker-status.json";
const queue = new SqliteBatchJobQueue(queuePath, { maxConcurrent: 1 });
const assets = new FileAssetCatalogRepository(catalogPath);
const presets = new FileTemplatePresetRepository(presetPath);
const outputs = new ProductionOutputManager(outputPath);
const storagePaths = [
  { label: "Batch workspace", path: resolve(workspacePath) },
  { label: "Production outputs", path: resolve(outputPath) },
  { label: "Voice-over files", path: resolve(publicPath, "voiceover", "batch") },
  { label: "Asset library", path: resolve(assetRoot) },
  { label: "Queue database", path: resolve(queuePath) },
];
const server = createProductionDashboardServer({
  queue,
  assets,
  presets,
  outputs,
  assetInboxDirectory: assetInboxPath,
  assetRoot,
  thumbnailRoot,
  workerStatusFile,
  storagePaths,
});

server.listen(port, "127.0.0.1", () => {
  console.log("Remotion Production Dashboard is running.");
  console.log(`URL: http://127.0.0.1:${port}`);
  console.log(`Batch queue: ${queuePath}`);
  console.log(`Asset catalog: ${catalogPath}`);
  console.log(`Asset import inbox: ${assetInboxPath}`);
  console.log(`Asset library: ${assetRoot}`);
  console.log(`Template presets: ${presetPath}`);
  console.log(`Production outputs: ${outputPath}`);
  console.log(`Worker heartbeat: ${workerStatusFile}`);
  console.log("Dashboard is bound to localhost; it is not exposed to the network.");
});

const shutdown = () => {
  server.close(() => {
    queue.close();
    process.exit(0);
  });
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
