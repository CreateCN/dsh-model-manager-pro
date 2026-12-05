import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import { LlmAdapter, LlmRuntime } from "@deepseek-ai/dsh-llm";
import type { GenerateOptions, StreamChunk } from "@deepseek-ai/dsh-llm";
import * as plugin from "../../src/host/index.ts";

class ExistingProvider extends LlmAdapter {
  override async *stream(
    _options: GenerateOptions,
  ): AsyncIterable<StreamChunk> {
    yield { type: "finish", reason: { kind: "stop" } };
  }
}

test("mount and disposal preserve an existing Provider and its catalog", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  ctx.llm.registerAdapter(["existing-provider"], new ExistingProvider());
  const before = ctx.llm.listProviders();
  const fixture = ctx.plugin(plugin);
  await fixture;
  assert.equal(ctx.llm.listProviders().length, before.length + 1);
  await fixture.dispose();
  assert.deepEqual(ctx.llm.listProviders(), before);
  assert.deepEqual(await ctx.llm.listModels("existing-provider"), []);
});

test("P01 fixture fails explicitly for tool options it does not implement", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin);
  const chunks = await Array.fromAsync(
    ctx.llm.stream({
      provider: "dsh-model-manager-p01",
      model: "p01-mock",
      messages: [],
      tools: [{ name: "example", description: "test", parameters: {} }],
    }),
  );
  assert.equal(chunks.length, 1);
  assert.deepEqual(chunks[0], {
    type: "finish",
    reason: {
      kind: "error",
      failure: {
        code: "UNSUPPORTED_OPTION",
        message: "P01 fixture does not implement tool calls",
      },
    },
  });
});
