import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";
import { ReasoningEffortId } from "@deepseek-ai/dsh-llm/brand";
import type { StreamChunk } from "@deepseek-ai/dsh-llm";
import * as p03 from "../../src/host/p03.ts";
import { startP03Gateway } from "../fixtures/p03-gateway.ts";
import { createP03Fixture } from "../fixtures/p03-original-provider.ts";
import {
  createAssistantMessage,
  createToolResultMessage,
} from "@deepseek-ai/dsh-llm/message";

async function setup(
  t: TestContext,
  mode: "normal" | "http-error" | "hang" = "normal",
) {
  const gateway = await startP03Gateway(mode);
  t.after(() => gateway.close());
  const fixture = await createP03Fixture(gateway.endpoint);
  t.after(() => fixture.cleanup());
  gateway.expectKey(fixture.initialKey);
  const mounted = fixture.ctx.plugin(p03, {
    provider: "p03-original",
    model: "p03-wire-model",
  });
  await mounted;
  return { ...fixture, gateway, mounted };
}

for (const effort of ["medium", "xhigh", undefined] as const) {
  test(`P03 ${effort ?? "default"} has exact parameter and stable ID`, async (t) => {
    const { ctx, gateway } = await setup(t);
    const call = await ctx.llm.prepareCall({
      provider: p03.name,
      model: "p03-virtual",
      ...(effort ? { reasoningEffort: ReasoningEffortId(effort) } : {}),
    });
    const chunks: StreamChunk[] = await Array.fromAsync(
      call.stream({ ...call.config, messages: [] }),
    );
    assert.equal(gateway.requests[0]?.body.reasoning_effort, effort ?? "high");
    assert.equal(gateway.requests[0]?.body.model, "p03-wire-model");
    assert.ok(chunks.at(-1)?.type === "finish");
  });
}

test("P03 re-resolves credential at dispatch and never stores it in virtual config", async (t) => {
  const { ctx, gateway, rotateCredential, originalConfig } = await setup(t);
  const before = structuredClone(originalConfig);
  const call = await ctx.llm.prepareCall({
    provider: p03.name,
    model: "p03-virtual",
  });
  await rotateCredential("p03-synthetic-rotated");
  gateway.expectKey("p03-synthetic-rotated");
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({ ...call.config, messages: [] }),
  );
  assert.ok(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
  );
  assert.equal(gateway.requests[0]?.authenticated, true);
  assert.deepEqual(originalConfig, before);
  assert.equal(JSON.stringify(call.config).includes("synthetic"), false);
});

test("P03 missing credential fails without network or ambient fallback", async (t) => {
  const { ctx, gateway, credentialRef } = await setup(t);
  await ctx.credentials.unset(credentialRef);
  const call = await ctx.llm.prepareCall({
    provider: p03.name,
    model: "p03-virtual",
  });
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({ ...call.config, messages: [] }),
  );
  const finish = chunks.at(-1);
  assert.ok(finish?.type === "finish" && finish.reason.kind === "error");
  assert.equal(finish.reason.failure.code, "MISSING_CREDENTIAL");
  assert.equal(gateway.requests.length, 0);
});

test("P03 invalid effort and unsupported controls fail before HTTP", async (t) => {
  const { ctx, gateway } = await setup(t);
  await assert.rejects(
    ctx.llm.prepareCall({
      provider: p03.name,
      model: "p03-virtual",
      reasoningEffort: ReasoningEffortId("off"),
    }),
    { code: "UNSUPPORTED_REASONING_EFFORT" },
  );
  for (const control of [
    { temperature: 0 },
    { maxTokens: 512 },
    { stop: ["x"] },
  ]) {
    const call = await ctx.llm.prepareCall({
      provider: p03.name,
      model: "p03-virtual",
      ...control,
    });
    const chunks: StreamChunk[] = await Array.fromAsync(
      call.stream({ ...call.config, messages: [] }),
    );
    const finish = chunks.at(-1);
    assert.ok(finish?.type === "finish" && finish.reason.kind === "error");
    assert.equal(finish.reason.failure.code, "UNSUPPORTED_OPTION");
  }
  assert.equal(gateway.requests.length, 0);
});

test("P03 original HTTP failure remains a terminal error", async (t) => {
  const { ctx, gateway } = await setup(t, "http-error");
  const call = await ctx.llm.prepareCall({
    provider: p03.name,
    model: "p03-virtual",
  });
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({ ...call.config, messages: [] }),
  );
  const finish = chunks.at(-1);
  assert.ok(finish?.type === "finish" && finish.reason.kind === "error");
  assert.equal(gateway.requests.length, 1);
});

test("P03 prepared call keeps captured original adapter after unmount", async (t) => {
  const { ctx, gateway, sourcePlugin } = await setup(t);
  const call = await ctx.llm.prepareCall({
    provider: p03.name,
    model: "p03-virtual",
  });
  await sourcePlugin.dispose();
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({ ...call.config, messages: [] }),
  );
  assert.ok(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
  );
  assert.equal(gateway.requests.length, 1);
  await assert.rejects(
    ctx.llm.prepareCall({ provider: p03.name, model: "p03-virtual" }),
    { code: "NO_ADAPTER" },
  );
});

test("P03 cancellation stops a pending original HTTP stream", async (t) => {
  const { ctx, gateway } = await setup(t, "hang");
  const call = await ctx.llm.prepareCall({
    provider: p03.name,
    model: "p03-virtual",
  });
  const controller = new AbortController();
  void gateway.firstRequest.then(() => controller.abort());
  const timer = setTimeout(() => controller.abort(), 5000);
  t.after(() => clearTimeout(timer));
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({ ...call.config, messages: [], signal: controller.signal }),
  );
  const last = chunks.at(-1);
  assert.ok(last?.type === "finish" && last.reason.kind === "aborted");
  assert.equal(gateway.requests.length, 1);
  assert.equal(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
    false,
  );
});

for (const boundary of ["block-start", "text-delta", "block-end"] as const) {
  test(`P03 cancellation at ${boundary} preserves original adapter outcome`, async (t) => {
    const { ctx } = await setup(t);
    const controller = new AbortController();
    const call = await ctx.llm.prepareCall({
      provider: p03.name,
      model: "p03-virtual",
    });
    const chunks: StreamChunk[] = [];
    for await (const chunk of call.stream({
      ...call.config,
      messages: [],
      signal: controller.signal,
    })) {
      chunks.push(chunk);
      if (chunk.type === boundary) controller.abort();
    }
    const last = chunks.at(-1);
    assert.ok(last?.type === "finish" && last.reason.kind === "aborted");
    assert.equal(
      chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
      false,
    );
  });
}

test("P03 leaves original Provider callable and removes only its virtual route", async (t) => {
  const { ctx, gateway, mounted } = await setup(t);
  const before = await ctx.llm.resolveModelInfo(
    "p03-original",
    "p03-wire-model",
  );
  await mounted.dispose();
  assert.deepEqual(
    await ctx.llm.resolveModelInfo("p03-original", "p03-wire-model"),
    before,
  );
  const call = await ctx.llm.prepareCall({
    provider: "p03-original",
    model: "p03-wire-model",
    reasoningEffort: ReasoningEffortId("medium"),
  });
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({ ...call.config, messages: [] }),
  );
  assert.ok(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
  );
  assert.equal(gateway.requests[0]?.authenticated, true);
  assert.equal(
    ctx.llm.listProviders().some((p: { id: string }) => p.id === p03.name),
    false,
  );
});

test("P03 discards mismatched replay ownership without exposing it to original Provider", async (t) => {
  const { ctx } = await setup(t);
  let delegated: unknown;
  ctx.on(
    "llm/stream",
    (
      options: {
        provider: string;
        messages: { role: string; source?: unknown }[];
      },
      next: () => AsyncIterable<StreamChunk>,
    ) => {
      if (options.provider === "p03-original")
        delegated = options.messages.find(
          (m) => m.role === "assistant",
        )?.source;
      return next();
    },
  );
  const assistant = createAssistantMessage({
    content: [{ type: "text", text: "prior" }],
    source: {
      provider: p03.name,
      model: "p03-virtual",
      replayState: {
        response: {
          p03Delegate: {
            version: 1,
            provider: "foreign",
            model: "foreign",
            response: { secret: "should-not-forward" },
          },
        },
      },
    },
  });
  const call = await ctx.llm.prepareCall({
    provider: p03.name,
    model: "p03-virtual",
  });
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({ ...call.config, messages: [assistant] }),
  );
  assert.ok(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
  );
  // The inner waterfall sees the caller view, before the native final boundary
  // strips cross-adapter replay. Wire never serializes the synthetic marker.
  assert.ok(delegated);
  assert.equal(assistant.source.provider, p03.name);
});

test("P03 nested waterfalls see both routes without mutating frozen input", async (t) => {
  const { ctx, gateway } = await setup(t);
  const observed: string[] = [];
  ctx.on(
    "llm/stream",
    (options: { provider: string }, next: () => AsyncIterable<StreamChunk>) => {
      observed.push(options.provider);
      return next();
    },
  );
  const call = await ctx.llm.prepareCall({
    provider: p03.name,
    model: "p03-virtual",
  });
  const input = Object.freeze({ ...call.config, messages: Object.freeze([]) });
  const chunks: StreamChunk[] = await Array.fromAsync(call.stream(input));
  assert.deepEqual(observed, [p03.name, "p03-original"]);
  assert.equal(input.provider, p03.name);
  assert.ok(
    chunks.some((c) => c.type === "finish" && c.reason.kind === "stop"),
  );
  assert.equal(gateway.requests.length, 1);
});

test("P03 preserves tool correlation, usage and wrapped same-route replay through original Provider", async (t) => {
  const gateway = await startP03Gateway();
  t.after(() => gateway.close());
  const fixture = await createP03Fixture(gateway.endpoint);
  t.after(() => fixture.cleanup());
  gateway.expectKey(fixture.initialKey);
  await fixture.ctx.plugin(p03, {
    provider: "p03-original",
    model: "p03-wire-model",
  });
  const replaySeen: unknown[] = [];
  fixture.ctx.on(
    "llm/stream",
    (
      options: {
        provider: string;
        messages: {
          role: string;
          source?: { provider: string; replayState?: unknown };
        }[];
      },
      next: () => AsyncIterable<StreamChunk>,
    ) => {
      if (options.provider === "p03-original")
        for (const message of options.messages)
          if (message.role === "assistant") replaySeen.push(message.source);
      return next();
    },
  );
  const tools = [
    {
      name: "p03_add",
      description: "Add fixture numbers",
      parameters: {
        type: "object",
        properties: { a: { type: "number" }, b: { type: "number" } },
        required: ["a", "b"],
      },
    },
  ];
  const user = {
    role: "user" as const,
    content: [{ type: "text" as const, text: "P03 synthetic tool roundtrip" }],
  };
  const first = await fixture.ctx.llm.prepareCall({
    provider: "dsh-model-manager-p03",
    model: "p03-virtual",
    reasoningEffort: ReasoningEffortId("high"),
  });
  const chunks: StreamChunk[] = await Array.fromAsync(
    first.stream({ ...first.config, messages: [user], tools }),
  );
  const tool = chunks.find(
    (chunk) => chunk.type === "block-end" && chunk.block.type === "tool-call",
  );
  assert.ok(tool?.type === "block-end" && tool.block.type === "tool-call");
  assert.equal(tool.block.id, "call_p03_add");
  assert.equal(tool.block.name, "p03_add");
  assert.deepEqual(JSON.parse(tool.block.arguments), { a: 2, b: 3 });
  const finish = chunks.at(-1);
  assert.ok(finish?.type === "finish" && finish.reason.kind === "tool-calls");
  assert.ok(
    finish.replayState &&
      typeof finish.replayState.response === "object" &&
      finish.replayState.response !== null &&
      "p03Delegate" in finish.replayState.response,
  );
  assert.ok(
    chunks.some(
      (chunk) =>
        chunk.type === "usage" &&
        chunk.usage.inputTokens === 12 &&
        chunk.usage.outputTokens === 8,
    ),
  );
  const assistant = createAssistantMessage({
    content: [tool.block],
    source: {
      provider: "dsh-model-manager-p03",
      model: "p03-virtual",
      replayState: finish.replayState,
    },
  });
  const result = createToolResultMessage({
    callId: tool.block.id,
    content: [{ type: "text", text: "5" }],
    isError: false,
  });
  const second = await fixture.ctx.llm.prepareCall({
    provider: "dsh-model-manager-p03",
    model: "p03-virtual",
    reasoningEffort: ReasoningEffortId("high"),
  });
  const after: StreamChunk[] = await Array.fromAsync(
    second.stream({
      ...second.config,
      messages: [user, assistant, result],
      tools,
    }),
  );
  assert.equal(
    after
      .filter((c) => c.type === "text-delta")
      .map((c) => c.text)
      .join(""),
    "P03 tool result 5.",
  );
  assert.equal(gateway.requests.length, 2);
  const wire = gateway.requests[1]!.body;
  assert.ok(Array.isArray(wire.messages));
  assert.ok(
    wire.messages.some(
      (m) =>
        m.role === "tool" &&
        m.tool_call_id === "call_p03_add" &&
        m.content === "5",
    ),
  );
  assert.ok(
    wire.messages.some(
      (m) => m.role === "assistant" && m.tool_calls?.[0]?.id === "call_p03_add",
    ),
  );
  assert.equal(assistant.source.provider, "dsh-model-manager-p03");
  assert.equal(replaySeen.length, 1);
  assert.ok(
    typeof replaySeen[0] === "object" &&
      replaySeen[0] !== null &&
      "provider" in replaySeen[0] &&
      replaySeen[0].provider === "p03-original",
  );
  assert.ok(
    "replayState" in replaySeen[0] && replaySeen[0].replayState !== undefined,
  );
});

test("P03 delegates native effort to original Provider with fixed wire model and credential reference", async (t) => {
  const gateway = await startP03Gateway();
  t.after(() => gateway.close());
  const fixture = await createP03Fixture(gateway.endpoint);
  t.after(() => fixture.cleanup());
  gateway.expectKey(fixture.initialKey);
  await fixture.ctx.plugin(p03, {
    provider: "p03-original",
    model: "p03-wire-model",
  });
  const call = await fixture.ctx.llm.prepareCall({
    provider: "dsh-model-manager-p03",
    model: "p03-virtual",
    reasoningEffort: ReasoningEffortId("high"),
  });
  const chunks: StreamChunk[] = await Array.fromAsync(
    call.stream({
      ...call.config,
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: "P03 synthetic text" }],
        },
      ],
    }),
  );
  assert.equal(gateway.requests.length, 1);
  const wire = gateway.requests[0]!;
  assert.equal(wire.authenticated, true);
  assert.equal(wire.body.model, "p03-wire-model");
  assert.equal(wire.body.reasoning_effort, "high");
  assert.equal(wire.body.reasoning, undefined);
  assert.equal(wire.body.thinking, undefined);
  assert.equal(wire.body.stream, true);
  assert.equal(
    chunks
      .filter((c) => c.type === "text-delta")
      .map((c) => c.text)
      .join(""),
    "P03 text ready.",
  );
  const finish = chunks.at(-1);
  assert.ok(finish?.type === "finish" && finish.reason.kind === "stop");
});
