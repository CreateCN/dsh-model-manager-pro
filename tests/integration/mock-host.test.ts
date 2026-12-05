import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import LlmRuntime from "@deepseek-ai/dsh-llm";
import * as plugin from "../../src/host/index.ts";

test("native LLM catalog advertises the mounted P01 Mock model", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin);
  assert.deepEqual(await ctx.llm.listModels("dsh-model-manager-p01"), [
    {
      provider: "dsh-model-manager-p01",
      id: "p01-mock",
      name: "P01 Mock (no network)",
      inputModalities: ["text"],
    },
  ]);
});
