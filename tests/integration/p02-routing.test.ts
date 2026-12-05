import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import LlmRuntime from "@deepseek-ai/dsh-llm";
import { ReasoningEffortId } from "@deepseek-ai/dsh-llm/brand";
import * as plugin from "../../src/host/p02.ts";
import { startMockGateway } from "../fixtures/p02-gateway.ts";

test("P02 medium selection reaches the exact upstream ID and completes a real SSE stream", async (t) => {
  const gateway = await startMockGateway();
  t.after(() => gateway.close());
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin, { endpoint: gateway.endpoint });
  const call = await ctx.llm.prepareCall({
    provider: "dsh-model-manager-p02",
    model: "p02-virtual",
    reasoningEffort: ReasoningEffortId("medium"),
  });
  const chunks = await Array.fromAsync(
    call.stream({
      ...call.config,
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: "P02 synthetic prompt" }],
        },
      ],
    }),
  );
  assert.deepEqual(chunks, [
    { type: "block-start", index: 0, blockType: "text" },
    { type: "text-delta", index: 0, text: "P02 " },
    { type: "text-delta", index: 0, text: "p02-model-medium ready." },
    {
      type: "block-end",
      index: 0,
      block: { type: "text", text: "P02 p02-model-medium ready." },
    },
    { type: "finish", reason: { kind: "stop" } },
  ]);
  assert.equal(call.config.model, "p02-virtual");
  assert.equal(gateway.requests.length, 1);
  const wire = gateway.requests[0]!;
  assert.equal(wire.method, "POST");
  assert.equal(wire.url, "/v1/chat/completions");
  assert.deepEqual(wire.body, {
    model: "p02-model-medium",
    messages: [{ role: "user", content: "P02 synthetic prompt" }],
    stream: true,
    max_tokens: 256,
  });
  assert.match(
    String(wire.headers["user-agent"]),
    /^deepseek-harness\/0\.2\.2-rc\.5 /,
  );
});

for (const [effort, model] of [
  ["high", "p02-model-high"],
  ["xhigh", "p02-model-xhigh"],
  [undefined, "p02-model-high"],
] as const) {
  test(`P02 ${effort ?? "default"} routes without any wire reasoning field`, async (t) => {
    const gateway = await startMockGateway();
    t.after(() => gateway.close());
    const ctx = new Context();
    t.after(() => ctx.fiber.dispose());
    await ctx.plugin(LlmRuntime);
    await ctx.plugin(plugin, { endpoint: gateway.endpoint });
    const call = await ctx.llm.prepareCall({
      provider: "dsh-model-manager-p02",
      model: "p02-virtual",
      ...(effort === undefined
        ? {}
        : { reasoningEffort: ReasoningEffortId(effort) }),
    });
    const chunks = await Array.fromAsync(
      call.stream({ ...call.config, messages: [] }),
    );
    assert.equal(call.config.model, "p02-virtual");
    assert.equal(call.config.reasoningEffort, effort ?? "high");
    assert.deepEqual(
      gateway.requests.map(({ body }) => body),
      [{ model, messages: [], stream: true, max_tokens: 256 }],
    );
    assert.deepEqual(chunks.at(-1), {
      type: "finish",
      reason: { kind: "stop" },
    });
    assert.deepEqual(
      chunks
        .filter((c) => c.type === "text-delta")
        .map((c) => c.text)
        .join(""),
      `P02 ${model} ready.`,
    );
    assert.deepEqual(chunks.at(-2), {
      type: "block-end",
      index: 0,
      block: { type: "text", text: `P02 ${model} ready.` },
    });
  });
}

test("P02 unknown effort and model fail before HTTP dispatch", async (t) => {
  const gateway = await startMockGateway();
  t.after(() => gateway.close());
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin, { endpoint: gateway.endpoint });
  await assert.rejects(
    ctx.llm.prepareCall({
      provider: "dsh-model-manager-p02",
      model: "p02-virtual",
      reasoningEffort: ReasoningEffortId("off"),
    }),
    { code: "UNSUPPORTED_REASONING_EFFORT" },
  );
  await assert.rejects(
    ctx.llm.prepareCall({
      provider: "dsh-model-manager-p02",
      model: "missing",
    }),
    { code: "UNKNOWN_MODEL" },
  );
  assert.equal(gateway.requests.length, 0);
});

for (const mode of ["truncated", "http-error", "malformed"] as const) {
  test(`P02 ${mode} response is an error finish, not success`, async (t) => {
    const gateway = await startMockGateway(mode);
    t.after(() => gateway.close());
    const ctx = new Context();
    t.after(() => ctx.fiber.dispose());
    await ctx.plugin(LlmRuntime);
    await ctx.plugin(plugin, { endpoint: gateway.endpoint });
    const call = await ctx.llm.prepareCall({
      provider: "dsh-model-manager-p02",
      model: "p02-virtual",
    });
    const chunks = await Array.fromAsync(
      call.stream({ ...call.config, messages: [] }),
    );
    const last = chunks.at(-1);
    assert.equal(last?.type, "finish");
    assert.ok(last?.type === "finish" && last.reason.kind === "error");
    assert.equal(last.reason.failure.code, "TRANSPORT");
    assert.equal(
      chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
      false,
    );
  });
}

test("P02 upstream length limit remains max-tokens", async (t) => {
  const gateway = await startMockGateway("length");
  t.after(() => gateway.close());
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin, { endpoint: gateway.endpoint });
  const call = await ctx.llm.prepareCall({
    provider: "dsh-model-manager-p02",
    model: "p02-virtual",
  });
  const chunks = await Array.fromAsync(
    call.stream({ ...call.config, messages: [] }),
  );
  assert.deepEqual(chunks.at(-1), {
    type: "finish",
    reason: { kind: "max-tokens" },
  });
});

test("P02 cancellation after a text delta terminates as aborted", async (t) => {
  const gateway = await startMockGateway();
  t.after(() => gateway.close());
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin, { endpoint: gateway.endpoint });
  const call = await ctx.llm.prepareCall({
    provider: "dsh-model-manager-p02",
    model: "p02-virtual",
  });
  const controller = new AbortController();
  const chunks = [];
  for await (const chunk of call.stream({
    ...call.config,
    messages: [],
    signal: controller.signal,
  })) {
    chunks.push(chunk);
    if (chunk.type === "text-delta") controller.abort();
  }
  assert.deepEqual(chunks.at(-1)?.type, "finish");
  assert.ok(chunks.at(-1)?.type === "finish");
  assert.equal(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "aborted"),
    true,
  );
  assert.equal(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
    false,
  );
});

for (const boundary of ["block-start", "block-end"] as const) {
  test(`P02 cancellation at ${boundary} emits no later normal content or stop`, async (t) => {
    const gateway = await startMockGateway();
    t.after(() => gateway.close());
    const ctx = new Context();
    t.after(() => ctx.fiber.dispose());
    await ctx.plugin(LlmRuntime);
    await ctx.plugin(plugin, { endpoint: gateway.endpoint });
    const call = await ctx.llm.prepareCall({
      provider: "dsh-model-manager-p02",
      model: "p02-virtual",
    });
    const controller = new AbortController();
    const chunks = [];
    for await (const chunk of call.stream({
      ...call.config,
      messages: [],
      signal: controller.signal,
    })) {
      chunks.push(chunk);
      if (chunk.type === boundary) controller.abort();
    }
    const boundaryIndex = chunks.findIndex((chunk) => chunk.type === boundary);
    assert.ok(boundaryIndex >= 0);
    assert.equal(chunks.length, boundaryIndex + 2);
    const terminal = chunks.at(-1);
    assert.ok(
      terminal?.type === "finish" && terminal.reason.kind === "aborted",
    );
  });
}

test("P02 accepts empty native tool history without enabling tools", async (t) => {
  const gateway = await startMockGateway();
  t.after(() => gateway.close());
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin, { endpoint: gateway.endpoint });
  const call = await ctx.llm.prepareCall({
    provider: "dsh-model-manager-p02",
    model: "p02-virtual",
  });
  const chunks = await Array.fromAsync(
    call.stream({
      ...call.config,
      messages: [],
      tools: [],
      toolHistory: { tools: [], updates: [] },
    }),
  );
  assert.deepEqual(chunks.at(-1), { type: "finish", reason: { kind: "stop" } });
  assert.equal(gateway.requests.length, 1);
});

test("P02 rejects tool declarations before HTTP and preserves P01 on disposal", async (t) => {
  const gateway = await startMockGateway();
  t.after(() => gateway.close());
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  const existing = await import("../../src/host/index.ts");
  await ctx.plugin(existing);
  const before = ctx.llm.listProviders();
  const mounted = ctx.plugin(plugin, { endpoint: gateway.endpoint });
  await mounted;
  const call = await ctx.llm.prepareCall({
    provider: "dsh-model-manager-p02",
    model: "p02-virtual",
  });
  const chunks = await Array.fromAsync(
    call.stream({
      ...call.config,
      messages: [],
      tools: [{ name: "test", description: "synthetic", parameters: {} }],
    }),
  );
  const finish = chunks.at(-1);
  assert.ok(finish?.type === "finish" && finish.reason.kind === "error");
  assert.equal(finish.reason.failure.code, "UNSUPPORTED_OPTION");
  assert.equal(gateway.requests.length, 0);
  await mounted.dispose();
  assert.deepEqual(ctx.llm.listProviders(), before);
  assert.equal(
    (await ctx.llm.listModels("dsh-model-manager-p01"))[0]?.id,
    "p01-mock",
  );
});

test("P02 exposes one stable VirtualModel with three ordered native efforts", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(LlmRuntime);
  await ctx.plugin(plugin, { endpoint: "http://127.0.0.1:12345" });
  assert.deepEqual(await ctx.llm.listModels("dsh-model-manager-p02"), [
    {
      provider: "dsh-model-manager-p02",
      id: "p02-virtual",
      name: "P02 VirtualModel (local Mock)",
      inputModalities: ["text"],
    },
  ]);
  const info = await ctx.llm.resolveModelInfo(
    "dsh-model-manager-p02",
    "p02-virtual",
  );
  assert.deepEqual(info.reasoning, {
    efforts: [
      { id: "medium", name: "Medium (fixture)" },
      { id: "high", name: "High (fixture)" },
      { id: "xhigh", name: "XHigh (fixture)" },
    ],
    defaultEffort: "high",
  });
});
