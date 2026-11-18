import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { access, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { MarketingVideoRenderRequest } from "./MarketingVideoBatchHandler";

type RendererOptions = {
  projectRoot?: string;
  entryFile?: string;
  cliPath?: string;
  nodeExecutable?: string;
};

function resolveRemotionCli(): string {
  const require = createRequire(__filename);
  let current = path.dirname(require.resolve("@remotion/cli"));
  while (true) {
    const manifestPath = path.join(current, "package.json");
    try {
      const manifest = JSON.parse(require("node:fs").readFileSync(manifestPath, "utf8")) as {
        name?: string;
        bin?: string | Record<string, string>;
      };
      if (manifest.name === "@remotion/cli") {
        const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.remotion;
        if (!bin) throw new Error("@remotion/cli package does not expose a remotion binary.");
        return path.resolve(current, bin);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("does not expose")) throw error;
    }
    const parent = path.dirname(current);
    if (parent === current) throw new Error("Could not locate the installed @remotion/cli executable.");
    current = parent;
  }
}

function tail(value: string): string {
  return value.length > 8_000 ? value.slice(-8_000) : value;
}

async function terminateProcessTree(child: ChildProcess): Promise<void> {
  if (!child.pid) return;
  if (process.platform === "win32") {
    await new Promise<void>((resolve) => {
      const killer = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
        windowsHide: true,
        stdio: "ignore",
      });
      killer.once("error", () => resolve());
      killer.once("exit", () => resolve());
    });
    return;
  }
  try {
    process.kill(-child.pid, "SIGTERM");
    const forceTimer = setTimeout(() => {
      try { process.kill(-child.pid!, "SIGKILL"); } catch { child.kill("SIGKILL"); }
    }, 3_000);
    forceTimer.unref();
    child.once("exit", () => clearTimeout(forceTimer));
  } catch {
    child.kill("SIGKILL");
  }
}

export class RemotionCliRenderer {
  private readonly projectRoot: string;
  private readonly entryFile: string;
  private readonly cliPath?: string;
  private readonly nodeExecutable: string;

  constructor(options: RendererOptions = {}) {
    this.projectRoot = path.resolve(options.projectRoot ?? process.cwd());
    this.entryFile = path.resolve(this.projectRoot, options.entryFile ?? "src/index.ts");
    this.cliPath = options.cliPath ? path.resolve(options.cliPath) : undefined;
    this.nodeExecutable = options.nodeExecutable ?? process.execPath;
  }

  async render(request: MarketingVideoRenderRequest): Promise<void> {
    if (request.signal.aborted) throw new Error("Render was cancelled before the Remotion process started.");
    if (!request.compositionId.trim()) throw new Error("Remotion composition ID is required.");
    if (request.preset.render.concurrency !== 1) {
      throw new Error("The current Remotion renderer only permits concurrency 1.");
    }
    if (!["h264", "h265"].includes(request.preset.render.codec)) {
      throw new Error("The current MP4 renderer supports h264 and h265 codecs only.");
    }

    const propsPath = path.resolve(request.propsPath);
    const outputPath = path.resolve(request.outputPath);
    await Promise.all([access(this.entryFile), access(propsPath)]);
    await readFile(propsPath, "utf8").then((value) => JSON.parse(value) as unknown);
    await mkdir(path.dirname(outputPath), { recursive: true });

    const cliPath = this.cliPath ?? resolveRemotionCli();
    await access(cliPath);
    const args = [
      cliPath,
      "render",
      this.entryFile,
      request.compositionId,
      outputPath,
      `--props=${propsPath}`,
      `--codec=${request.preset.render.codec}`,
      "--concurrency=1",
    ];

    await new Promise<void>((resolve, reject) => {
      const child = spawn(this.nodeExecutable, args, {
        cwd: this.projectRoot,
        windowsHide: true,
        detached: process.platform !== "win32",
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        request.signal.removeEventListener("abort", onAbort);
        if (error) reject(error);
        else resolve();
      };
      const onAbort = () => {
        if (settled) return;
        void terminateProcessTree(child).catch(() => child.kill("SIGKILL"));
      };
      child.stdout?.on("data", (chunk: Buffer) => { stdout = tail(stdout + chunk.toString()); });
      child.stderr?.on("data", (chunk: Buffer) => { stderr = tail(stderr + chunk.toString()); });
      child.once("error", (error) => finish(new Error(`Could not start Remotion CLI: ${error.message}`)));
      child.once("exit", (code, signal) => {
        if (request.signal.aborted) {
          finish(new Error("Remotion render was cancelled."));
        } else if (code !== 0) {
          finish(new Error([
            `Remotion CLI exited with code ${String(code)} (signal: ${String(signal)}).`,
            stderr.trim() ? `stderr: ${stderr.trim()}` : "",
            stdout.trim() ? `stdout: ${stdout.trim()}` : "",
          ].filter(Boolean).join("\\n")));
        } else {
          finish();
        }
      });
      request.signal.addEventListener("abort", onAbort, { once: true });
      if (request.signal.aborted) onAbort();
    });
  }
}
