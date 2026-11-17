const test = require("node:test");
const assert = require("node:assert/strict");
const { BatchPipeline, createPipelineHandler } = require("../.test-build/features/batch/BatchPipeline.js");

function createContext(overrides = {}) {
  const calls = [];
  return {
    calls,
    throwIfCancelled: () => {
      calls.push(["check"]);
      if (overrides.cancelled) throw new Error("cancelled");
    },
    log: (...args) => calls.push(["log", ...args]),
    reportProgress: (...args) => calls.push(["progress", ...args]),
  };
}

test("pipeline executes stages in order and reports monotonic progress", async () => {
  const context = createContext();
  const pipeline = new BatchPipeline([
    { name: "script", run: async (_context, state) => ({ ...state, script: true }) },
    { name: "render", run: async (_context, state) => ({ ...state, rendered: true }) },
    { name: "publish", run: async (_context, state) => ({ ...state, published: true }) },
  ]);

  const result = await pipeline.execute(context, { input: true });
  assert.deepEqual(result.completedStages, ["script", "render", "publish"]);
  assert.deepEqual(result.state, { input: true, script: true, rendered: true, published: true });
  assert.deepEqual(context.calls.filter(([name]) => name === "progress").map((call) => call[1]), [33, 66, 100]);
});

test("pipeline stops before the next stage when cancellation is observed", async () => {
  const context = createContext({ cancelled: true });
  let executed = false;
  const pipeline = new BatchPipeline([
    { name: "first", run: async (_context, state) => { executed = true; return state; } },
  ]);

  await assert.rejects(() => pipeline.execute(context, {}), /cancelled/);
  assert.equal(executed, false);
});

test("pipeline rejects empty and duplicate stage names", () => {
  assert.throws(() => new BatchPipeline([]), /at least one stage/);
  assert.throws(() => new BatchPipeline([
    { name: "same", run: async (_context, state) => state },
    { name: "same", run: async (_context, state) => state },
  ]), /Duplicate/);
});

test("pipeline handler creates initial state before execution", async () => {
  const context = createContext();
  const pipeline = new BatchPipeline([
    { name: "prepare", run: async (_context, state) => ({ ...state, prepared: true }) },
  ]);
  const handler = createPipelineHandler(pipeline, () => ({ created: true }));
  const result = await handler(context);
  assert.deepEqual(result.state, { created: true, prepared: true });
});
