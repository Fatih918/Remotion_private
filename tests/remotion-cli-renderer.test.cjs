const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, mkdir, readFile, rm, writeFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { RemotionCliRenderer } = require("../.test-build/features/batch/RemotionCliRenderer.js");

test("RemotionCliRenderer invokes the CLI with safe argument boundaries and preset settings", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "remotion-renderer-"));
  try {
    const entryFile = path.join(root, "src", "index.ts");
    const propsPath = path.join(root, "props with spaces.json");
    const outputPath = path.join(root, "output with spaces.mp4");
    const cliPath = path.join(root, "fake-remotion-cli.cjs");
    const capturePath = path.join(root, "captured.json");
    await mkdir(path.dirname(entryFile), { recursive: true });
    await writeFile(entryFile, "export {};", "utf8");
    await writeFile(propsPath, JSON.stringify({ title: "safe args" }), "utf8");
    await writeFile(cliPath, [
      'const fs = require("node:fs");',
      'const args = process.argv.slice(2);',
      `fs.writeFileSync(${JSON.stringify(capturePath)}, JSON.stringify(args));`,
      'const output = args[3];',
      'fs.writeFileSync(output, "fake mp4 output");',
    ].join("\n"), "utf8");

    const renderer = new RemotionCliRenderer({
      projectRoot: root,
      entryFile: "src/index.ts",
      cliPath,
    });
    const preset = {
      id: "marketing-vertical",
      name: "Marketing Vertical",
      compositionId: "MarketingVideo",
      format: { width: 720, height: 1280, fps: 30 },
      render: { codec: "h264", concurrency: 1 },
      style: { accentColor: "#112233", backgroundColor: "#000000", textColor: "#FFFFFF" },
      createdAt: "2026-11-18T00:00:00.000Z",
      updatedAt: "2026-11-18T00:00:00.000Z",
    };
    await renderer.render({
      compositionId: "MarketingVideo",
      propsPath,
      outputPath,
      preset,
      signal: new AbortController().signal,
    });

    const args = JSON.parse(await readFile(capturePath, "utf8"));
    assert.equal(args[0], "render");
    assert.equal(args[1], entryFile);
    assert.equal(args[2], "MarketingVideo");
    assert.equal(args[3], outputPath);
    assert.ok(args.includes(`--props=${propsPath}`));
    assert.ok(args.includes("--codec=h264"));
    assert.ok(args.includes("--concurrency=1"));
    assert.equal(await readFile(outputPath, "utf8"), "fake mp4 output");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("RemotionCliRenderer rejects unsupported concurrency and pre-aborted jobs", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "remotion-renderer-validation-"));
  try {
    const entryFile = path.join(root, "index.ts");
    const propsPath = path.join(root, "props.json");
    await writeFile(entryFile, "", "utf8");
    await writeFile(propsPath, "{}", "utf8");
    const renderer = new RemotionCliRenderer({ projectRoot: root, entryFile, cliPath: process.execPath });
    const preset = {
      id: "marketing-vertical",
      name: "Marketing Vertical",
      compositionId: "MarketingVideo",
      format: { width: 720, height: 1280, fps: 30 },
      render: { codec: "h264", concurrency: 2 },
      style: { accentColor: "#112233", backgroundColor: "#000000", textColor: "#FFFFFF" },
      createdAt: "2026-11-18T00:00:00.000Z",
      updatedAt: "2026-11-18T00:00:00.000Z",
    };
    await assert.rejects(renderer.render({
      compositionId: "MarketingVideo",
      propsPath,
      outputPath: path.join(root, "out.mp4"),
      preset,
      signal: new AbortController().signal,
    }), /concurrency 1/);
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(renderer.render({
      compositionId: "MarketingVideo",
      propsPath,
      outputPath: path.join(root, "out.mp4"),
      preset: { ...preset, render: { codec: "h264", concurrency: 1 } },
      signal: controller.signal,
    }), /cancelled/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
