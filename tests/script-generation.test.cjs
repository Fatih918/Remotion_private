const assert = require("node:assert/strict");
const test = require("node:test");

const { generateMarketingScript } = require("../.test-build/features/script/generateMarketingScript.js");

const validBrief = {
  brandName: "Veins",
  productName: "E-book Produktivitas",
  productDescription: "Panduan digital untuk mulai menghasilkan uang dari rumah.",
  targetAudience: "Pemula yang ingin mulai bekerja secara online.",
  keyFeatures: ["Langkah praktis", "Materi ringkas"],
  tone: "educational",
  objective: "conversion",
};

const validScript = {
  hook: "Mulai dari rumah, dengan langkah yang jelas.",
  problem: "Banyak pemula bingung harus memulai dari mana.",
  solution: "Gunakan panduan terstruktur untuk menentukan langkah awal.",
  benefits: ["Lebih terarah", "Mudah dipelajari"],
  callToAction: "Pelajari panduannya sekarang.",
};

const createProvider = (response, onGenerate = () => {}) => ({
  generateText: async (prompt) => {
    onGenerate(prompt);
    return response;
  },
});

test("generates a valid marketing video from a valid brief", async () => {
  let receivedPrompt = "";
  const result = await generateMarketingScript(
    validBrief,
    createProvider(JSON.stringify(validScript), (prompt) => {
      receivedPrompt = prompt;
    }),
  );

  assert.equal(result.brandName, validBrief.brandName);
  assert.equal(result.productName, validBrief.productName);
  assert.equal(result.hook, validScript.hook);
  assert.deepEqual(result.benefits, validScript.benefits);
  assert.match(receivedPrompt, /Veins/);
  assert.equal(result.accentColor, "#F97316");
  assert.equal(result.backgroundColor, "#111827");
  assert.equal(result.textColor, "#FFFFFF");
});

test("rejects invalid JSON returned by the provider", async () => {
  await assert.rejects(
    generateMarketingScript(validBrief, createProvider("{not-json")),
    /invalid JSON/i,
  );
});

test("rejects provider output that does not match the script schema", async () => {
  const invalidScript = { ...validScript, callToAction: "" };

  await assert.rejects(
    generateMarketingScript(validBrief, createProvider(JSON.stringify(invalidScript))),
    (error) => error?.name === "ZodError",
  );
});

test("does not call the provider when the input brief is invalid", async () => {
  let providerCalled = false;
  const invalidBrief = { ...validBrief, brandName: "" };

  await assert.rejects(
    generateMarketingScript(
      invalidBrief,
      createProvider(JSON.stringify(validScript), () => {
        providerCalled = true;
      }),
    ),
    (error) => error?.name === "ZodError",
  );

  assert.equal(providerCalled, false);
});

test("keeps trusted brand and visual fields from the brief, not provider output", async () => {
  const providerOutput = {
    ...validScript,
    brandName: "Untrusted Brand",
    productName: "Untrusted Product",
    accentColor: "#000000",
    backgroundColor: "#000000",
    textColor: "#000000",
    price: "Rp1",
  };

  const brief = {
    ...validBrief,
    price: "Rp49.000",
    accentColor: "#123456",
    backgroundColor: "#654321",
    textColor: "#ABCDEF",
  };

  const result = await generateMarketingScript(
    brief,
    createProvider(JSON.stringify(providerOutput)),
  );

  assert.equal(result.brandName, brief.brandName);
  assert.equal(result.productName, brief.productName);
  assert.equal(result.price, brief.price);
  assert.equal(result.accentColor, brief.accentColor);
  assert.equal(result.backgroundColor, brief.backgroundColor);
  assert.equal(result.textColor, brief.textColor);
});

test("rejects scripts with more than three benefits", async () => {
  const tooManyBenefits = {
    ...validScript,
    benefits: ["Satu", "Dua", "Tiga", "Empat"],
  };

  await assert.rejects(
    generateMarketingScript(validBrief, createProvider(JSON.stringify(tooManyBenefits))),
    (error) => error?.name === "ZodError",
  );
});

test("rejects script text that exceeds the configured character limit", async () => {
  const tooLongHook = {
    ...validScript,
    hook: "x".repeat(181),
  };

  await assert.rejects(
    generateMarketingScript(validBrief, createProvider(JSON.stringify(tooLongHook))),
    (error) => error?.name === "ZodError",
  );
});
