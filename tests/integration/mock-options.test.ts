import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import LlmRuntime from "@deepseek-ai/dsh-llm";
import * as plugin from "../../src/host/index.ts";

test("unsupported generation controls fail rather than returning fake success", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin);
  for (const option of [
    { stop: ["Mock"] },
    { temperature: 0.1 },
    { maxTokens: 1 },
  ]) {
    const chunks = await Array.fromAsync(
      ctx.llm.stream({
        provider: "dsh-model-manager-p01",
        model: "p01-mock",
        messages: [],
        ...option,
      }),
    );
    assert.equal(chunks.length, 1);
    const terminal = chunks[0];
    assert.equal(terminal?.type, "finish");
    if (terminal?.type === "finish") {
      assert.equal(terminal.reason.kind, "error");
      if (terminal.reason.kind === "error")
        assert.equal(terminal.reason.failure.code, "UNSUPPORTED_OPTION");
    }
  }
});
