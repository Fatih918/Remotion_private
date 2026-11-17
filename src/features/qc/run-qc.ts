import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { runVideoQualityCheck } from "./runVideoQualityCheck";

function readOption(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${name}.`);
  return value;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.log("Usage: npm run qc -- --input <video.mp4> [--props <composition-props.json>] [--report <report.json>] [--ffprobe <path>]");
    return;
  }
  const input = readOption(args, "--input");
  if (!input) throw new Error("--input is required.");
  const reportPath = resolve(readOption(args, "--report") ?? "out/qc-report.json");
  const report = await runVideoQualityCheck({
    videoPath: input,
    propsPath: readOption(args, "--props"),
    ffprobePath: readOption(args, "--ffprobe"),
  });
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`QC status: ${report.status.toUpperCase()}`);
  for (const check of report.checks) {
    console.log(`[${check.status.toUpperCase()}] ${check.id}: ${check.message}`);
  }
  console.log(`Report: ${reportPath}`);
  if (report.status === "failed") process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(`Video QC failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
