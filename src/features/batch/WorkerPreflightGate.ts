import type { ProductionPreflightReport } from "../dashboard/ProductionPreflight";

export function assertProductionPreflightReady(report: ProductionPreflightReport): void {
  const blocked = report.checks.filter((item) => item.status === "blocked");
  if (blocked.length === 0) return;

  const details = blocked.map((item) => `- ${item.label}: ${item.message}`).join("\n");
  throw new Error(
    `Production preflight blocked worker startup (${blocked.length} blocking check(s)):\n${details}\nResolve the blocking checks, then restart the worker.`,
  );
}
