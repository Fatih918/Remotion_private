const assert = require("node:assert/strict");
const test = require("node:test");

const {
  OllamaTextGenerationProvider,
} = require("../.test-build/features/ollama/OllamaTextGenerationProvider.js");

const createResponse = (payload, options = {}) => ({
  ok: options.ok ?? true,
  status: options.status ?? 200,
  json: async () => payload,
});

test("sends a non-streaming JSON chat request to the configured Ollama model", async () => {
  let requestUrl = "";
  let requestOptions;

  const provider = new OllamaTextGenerationProvider({
    model: "qwen3:1.7b",
    fetch: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return createResponse({ message: { content: '{"hook":"test"}' } });
    },
  });

  const result = await provider.generateText("Create a marketing script.");

  assert.equal(result, '{"hook":"test"}');
  assert.equal(requestUrl, "http://127.0.0.1:11434/api/chat");
  assert.equal(requestOptions.method, "POST");

  const body = JSON.parse(requestOptions.body);
  assert.equal(body.model, "qwen3:1.7b");
  assert.equal(body.stream, false);
  assert.equal(body.format, "json");
  assert.equal(body.messages[0].content, "Create a marketing script.");
});

test("supports a custom base URL and removes trailing slashes", async () => {
  let requestUrl = "";

  const provider = new OllamaTextGenerationProvider({
    baseUrl: "http://localhost:11434///",
    model: "llama3.2:3b",
    fetch: async (url) => {
      requestUrl = url;
      return createResponse({ message: { content: "ok" } });
    },
  });

  await provider.generateText("prompt");

  assert.equal(requestUrl, "http://localhost:11434/api/chat");
});

test("rejects an empty prompt without making a request", async () => {
  let called = false;
  const provider = new OllamaTextGenerationProvider({
    fetch: async () => {
      called = true;
      return createResponse({ message: { content: "ok" } });
    },
  });

  await assert.rejects(provider.generateText("  "), /prompt cannot be empty/i);
  assert.equal(called, false);
});

test("reports a connection failure with actionable guidance", async () => {
  const provider = new OllamaTextGenerationProvider({
    fetch: async () => {
      throw new Error("connection refused");
    },
  });

  await assert.rejects(
    provider.generateText("prompt"),
    /Could not connect to Ollama/i,
  );
});

test("reports non-success HTTP responses", async () => {
  const provider = new OllamaTextGenerationProvider({
    fetch: async () => createResponse({}, { ok: false, status: 404 }),
  });

  await assert.rejects(
    provider.generateText("prompt"),
    /HTTP 404/i,
  );
});

test("rejects responses without message content", async () => {
  const provider = new OllamaTextGenerationProvider({
    fetch: async () => createResponse({ response: "not chat format" }),
  });

  await assert.rejects(
    provider.generateText("prompt"),
    /did not contain message.content/i,
  );
});

test("validates model name and temperature configuration", () => {
  assert.throws(
    () => new OllamaTextGenerationProvider({ model: " " }),
    /model name is required/i,
  );

  assert.throws(
    () => new OllamaTextGenerationProvider({ temperature: 2.1 }),
    /temperature must be between 0 and 2/i,
  );
});
