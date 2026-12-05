import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import LlmRuntime from "@deepseek-ai/dsh-llm";
import * as plugin from "../../src/host/index.ts";

test("prepared P01 call returns fixed text without echoing input or making network requests", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin);
  const call = await ctx.llm.prepareCall({
    provider: "dsh-model-manager-p01",
    model: "p01-mock",
  });
  const chunks = await Array.fromAsync(
    call.stream({
      ...call.config,
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: "PRIVATE-DO-NOT-ECHO" }],
        },
      ],
    }),
  );
  assert.deepEqual(chunks, [
    { type: "block-start", index: 0, blockType: "text" },
    { type: "text-delta", index: 0, text: "P01 Mock ready." },
    {
      type: "block-end",
      index: 0,
      block: { type: "text", text: "P01 Mock ready." },
    },
    { type: "finish", reason: { kind: "stop" } },
  ]);
});
