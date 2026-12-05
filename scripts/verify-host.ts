import assert from "node:assert/strict";
import { Context } from "@deepseek-ai/cordis";
import LlmRuntime from "@deepseek-ai/dsh-llm";
import * as plugin from "../src/host/index.ts";

const ctx = new Context();
try {
  await ctx.plugin(LlmRuntime);
  const baseline = ctx.llm.listProviders();
  const mounted = ctx.plugin(plugin);
  await mounted;
  const catalog = await ctx.llm.listModels("dsh-model-manager-p01");
  const model = await ctx.llm.resolveModelInfo(
    "dsh-model-manager-p01",
    "p01-mock",
  );
  const prepared = await ctx.llm.prepareCall({
    provider: "dsh-model-manager-p01",
    model: "p01-mock",
  });
  const chunks = await Array.fromAsync(
    prepared.stream({ ...prepared.config, messages: [] }),
  );
  assert.equal(catalog[0]?.id, "p01-mock");
  const terminal = chunks.at(-1);
  assert.ok(
    terminal?.type === "finish",
    "Mock verification requires a terminal finish",
  );
  assert.equal(
    terminal.reason.kind,
    "stop",
    "Mock verification requires a normal stop",
  );
  const text = chunks
    .filter((chunk) => chunk.type === "text-delta")
    .map((chunk) => chunk.text)
    .join("");
  assert.equal(
    text,
    "P01 Mock ready.",
    "Mock verification requires complete text",
  );
  const content = chunks.filter((chunk) => chunk.type !== "usage");
  const start = content[0];
  const end = content.at(-2);
  assert.ok(
    start?.type === "block-start" && start.blockType === "text",
    "Mock verification requires a text block start",
  );
  assert.ok(
    end?.type === "block-end",
    "Mock verification requires a complete text block",
  );
  assert.equal(
    end.index,
    start.index,
    "Mock verification requires matching text block indices",
  );
  assert.ok(
    content
      .slice(1, -2)
      .every(
        (chunk) => chunk.type === "text-delta" && chunk.index === start.index,
      ),
    "Mock verification requires ordered text deltas for the same block",
  );
  assert.deepEqual(
    end.block,
    { type: "text", text: "P01 Mock ready." },
    "Mock verification requires a complete text block",
  );
  await mounted.dispose();
  assert.deepEqual(ctx.llm.listProviders(), baseline);
  console.log(
    JSON.stringify(
      {
        host: "@deepseek-ai/dsh-llm@0.2.2-rc.5",
        node: process.version,
        catalog,
        model,
        chunks,
        cleanup: "original provider list restored",
      },
      null,
      2,
    ),
  );
} finally {
  await ctx.fiber.dispose();
}
