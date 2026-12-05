import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import LlmRuntime from "@deepseek-ai/dsh-llm";
import * as plugin from "../../src/host/index.ts";

test("exact P01 metadata declares a bounded text-only fixture", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin);
  assert.deepEqual(
    await ctx.llm.resolveModelInfo("dsh-model-manager-p01", "p01-mock"),
    {
      provider: "dsh-model-manager-p01",
      id: "p01-mock",
      name: "P01 Mock (no network)",
      inputModalities: ["text"],
      context: { contextWindow: 8192 },
      defaultMaxTokens: 256,
    },
  );
  await assert.rejects(
    ctx.llm.resolveModelInfo("dsh-model-manager-p01", "unknown"),
    { code: "UNKNOWN_MODEL" },
  );
});
