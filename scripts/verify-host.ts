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
  assert.equal(chunks.at(-1)?.type, "finish");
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
