import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import LlmRuntime from "@deepseek-ai/dsh-llm";
import * as plugin from "../../src/host/index.ts";

test("cancelling after the first chunk prevents further Mock text", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin);
  const controller = new AbortController();
  const stream = ctx.llm.stream({
    provider: "dsh-model-manager-p01",
    model: "p01-mock",
    messages: [],
    signal: controller.signal,
  });
  const iterator = stream[Symbol.asyncIterator]();
  assert.equal((await iterator.next()).value?.type, "block-start");
  controller.abort();
  const remaining = await Array.fromAsync({
    [Symbol.asyncIterator]: () => iterator,
  });
  assert.equal(remaining.length, 1);
  const terminal = remaining[0];
  assert.equal(terminal?.type, "finish");
  if (terminal?.type === "finish")
    assert.equal(terminal.reason.kind, "aborted");
});
