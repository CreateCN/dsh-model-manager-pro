import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { StreamChunk } from "@deepseek-ai/dsh-llm";
import * as p03 from "../src/host/p03.ts";
import { startP03Gateway } from "../tests/fixtures/p03-gateway.ts";
import {
  createP03Fixture,
  loadNative,
} from "../tests/fixtures/p03-original-provider.ts";

/**
 * Pinned native Agent → virtual adapter → original pi-ai → local HTTP evidence.
 * Only createP03Fixture's private temporary credentials store is written; no
 * profile, persistent Session, global default, or external model is accessed.
 * Run: "$DSH_NODE_EXECUTABLE" --experimental-strip-types scripts/p03-native-selection.ts
 */
interface ObservedEvent {
  type: string;
  seq: number;
  data: unknown;
}
type ObservedFrame =
  | { type: "start"; attemptId: string; revision: number }
  | {
      type: "chunk";
      attemptId: string;
      revision: number;
      index: number;
      chunk: StreamChunk;
    }
  | {
      type: "end";
      attemptId: string;
      revision: number;
      index: number;
      outcome: { kind: string; eventType?: string };
    };

const gateway = await startP03Gateway();
const fixture = await createP03Fixture(gateway.endpoint).catch(
  async (error) => {
    await gateway.close();
    throw error;
  },
);
const { ctx } = fixture;
const evidence: unknown[] = [];
const executed: unknown[] = [];
let report: unknown;
try {
  gateway.expectKey(fixture.initialKey);
  const llm = await loadNative("@deepseek-ai/dsh-llm");
  const session = await loadNative("@deepseek-ai/dsh-session");
  for (const name of [
    "@deepseek-ai/dsh-session",
    "@deepseek-ai/dsh-session-projection",
    "@deepseek-ai/dsh-agent",
    "@deepseek-ai/dsh-system-prompt",
    "@deepseek-ai/dsh-tools",
    "@deepseek-ai/dsh-tool-executor-native",
    "@deepseek-ai/dsh-agent-loop",
  ]) {
    const module = await loadNative(name);
    await ctx.plugin(module.default ?? module);
  }
  assert.equal(ctx.get("sessionPersistence"), undefined);
  assert.equal(ctx.get("sessionController"), undefined);
  assert.equal(ctx.get("agentDefaultModel"), undefined);
  const baselineProviders = ctx.llm.listProviders();
  const mounted = ctx.plugin(p03, {
    provider: "p03-original",
    model: "p03-wire-model",
  });
  await mounted;
  const catalog = await ctx.llm.listModels(p03.name);
  assert.deepEqual(
    catalog.map((model: { id: string }) => model.id),
    ["p03-virtual"],
  );

  for (const scenario of [
    { effort: "medium", tool: false },
    { effort: "high", tool: false },
    { effort: "xhigh", tool: false },
    { effort: "high", tool: true },
  ] as const) {
    const events: ObservedEvent[] = [];
    const frames: ObservedFrame[] = [];
    const sessionId = session.SessionId(`p03-native-${randomUUID()}`);
    const requestStart = gateway.requests.length;
    const executionStart = executed.length;
    const selected = {
      provider: p03.name,
      model: "p03-virtual",
      reasoningEffort: llm.ReasoningEffortId(scenario.effort),
    };
    const handle = await ctx.agents.create({
      sessionId,
      setup(agentCtx: typeof ctx) {
        agentCtx.on(
          "session/event",
          (_session: unknown, event: ObservedEvent) => {
            events.push(event);
          },
        );
        agentCtx.on(
          "agent/assistant-stream",
          ({ frame }: { frame: ObservedFrame }) => {
            frames.push(frame);
          },
        );
        if (scenario.tool) {
          agentCtx.tools.register({
            name: "p03_add",
            description: "Add two fixture numbers.",
            parameters: {
              type: "object",
              properties: { a: { type: "number" }, b: { type: "number" } },
              required: ["a", "b"],
              additionalProperties: false,
            },
            output: {
              schema: { type: "number" },
              render(_args: unknown, value: number) {
                return [{ type: "text", text: String(value) }];
              },
            },
            async execute(args: unknown) {
              assert.ok(typeof args === "object" && args !== null);
              assert.ok("a" in args && "b" in args);
              assert.equal(args.a, 2);
              assert.equal(args.b, 3);
              const value = Number(args.a) + Number(args.b);
              executed.push({ arguments: structuredClone(args), value });
              return value;
            },
          });
        }
      },
    });
    try {
      const agent = handle.agent;
      agent.model.select(selected);
      assert.deepEqual(agent.model.current(), selected);
      agent.followup(
        llm.createUserMessage({
          content: [
            {
              type: "text",
              text: scenario.tool
                ? "Use p03_add with a=2 and b=3, then report the result."
                : `P03 ${scenario.effort} text probe.`,
            },
          ],
          source: { kind: "user" },
        }),
      );
      const deadline = setTimeout(
        () =>
          agent.cancel({ kind: "user", reason: "P03 native probe deadline" }),
        15_000,
      );
      try {
        await agent.whenIdle();
      } finally {
        clearTimeout(deadline);
      }
      assert.equal(agent.status, "idle");
      const requests = gateway.requests.slice(requestStart);
      assert.equal(requests.length, scenario.tool ? 2 : 1);
      for (const request of requests) {
        assert.equal(request.method, "POST");
        assert.equal(request.url, "/v1/chat/completions");
        assert.equal(request.authenticated, true);
        assert.match(
          request.userAgent ?? "",
          /^deepseek-harness\/0\.2\.2-rc\.5 /,
        );
        assert.equal(request.body.model, "p03-wire-model");
        assert.equal(request.body.reasoning_effort, scenario.effort);
        assert.equal(request.body.stream, true);
        assert.equal(request.body.max_tokens, 256);
      }
      assert.equal(executed.length - executionStart, scenario.tool ? 1 : 0);
      const selectionEvent = events.find(
        (event) => event.type === "model/selection",
      );
      assert.deepEqual(selectionEvent?.data, selected);
      assert.ok(events.some((event) => event.type === "request/header"));
      const header = agent.session.requestHeader();
      assert.equal(header.config.provider, p03.name);
      assert.equal(header.config.model, "p03-virtual");
      assert.equal(header.config.reasoningEffort, scenario.effort);
      assert.equal(header.config.maxTokens, 256);
      const endEvent = events.at(-1);
      assert.equal(endEvent?.type, "turn/end");
      assert.equal(
        (endEvent?.data as { reason: { kind: string } }).reason.kind,
        "completed",
      );
      const chunkFrames = frames.filter((frame) => frame.type === "chunk");
      const chunks = chunkFrames.map((frame) => frame.chunk);
      const finishes = chunks.filter((chunk) => chunk.type === "finish");
      assert.deepEqual(
        finishes.map((chunk) => chunk.reason.kind),
        scenario.tool ? ["tool-calls", "stop"] : ["stop"],
      );
      const usages = chunks.filter((chunk) => chunk.type === "usage");
      assert.equal(usages.length, requests.length);
      for (const chunk of usages) {
        assert.deepEqual(chunk.usage, {
          inputTokens: 12,
          outputTokens: 8,
          totalTokens: 20,
        });
      }
      const text = chunks
        .filter((chunk) => chunk.type === "text-delta")
        .map((chunk) => chunk.text)
        .join("");
      assert.equal(
        text,
        scenario.tool ? "P03 tool result 5." : "P03 text ready.",
      );
      const ends = frames.filter((frame) => frame.type === "end");
      assert.equal(ends.length, requests.length);
      for (const end of ends) {
        assert.equal(end.outcome.kind, "committed");
        assert.equal(end.outcome.eventType, "assistant/message");
        const attemptChunks = chunkFrames.filter(
          (frame) => frame.attemptId === end.attemptId,
        );
        assert.deepEqual(
          attemptChunks.map((frame) => frame.index),
          attemptChunks.map((_, index) => index),
        );
        assert.equal(end.index, attemptChunks.length);
      }
      if (scenario.tool) {
        assert.ok(events.some((event) => event.type === "tool/call"));
        assert.ok(events.some((event) => event.type === "tool/result"));
        const toolBlock = chunks.find(
          (chunk) =>
            chunk.type === "block-end" && chunk.block.type === "tool-call",
        );
        assert.ok(
          toolBlock?.type === "block-end" &&
            toolBlock.block.type === "tool-call",
        );
        assert.equal(toolBlock.block.id, "call_p03_add");
        assert.equal(toolBlock.block.name, "p03_add");
        assert.deepEqual(JSON.parse(toolBlock.block.arguments), { a: 2, b: 3 });
        const messages = requests[1]?.body.messages;
        assert.ok(Array.isArray(messages));
        assert.ok(
          messages.some(
            (message: {
              role: string;
              tool_call_id?: string;
              content?: unknown;
            }) =>
              message.role === "tool" &&
              message.tool_call_id === "call_p03_add" &&
              JSON.stringify(message.content).includes("5"),
          ),
        );
      }
      evidence.push({
        scenario,
        sessionId,
        selected,
        requests,
        frames,
        events,
        executed: executed.slice(executionStart),
        text,
      });
    } finally {
      await handle.dispose();
    }
    assert.equal(ctx.agents.get(sessionId), undefined);
  }
  await mounted.dispose();
  assert.deepEqual(ctx.llm.listProviders(), baselineProviders);
  report = {
    probe:
      "P03 native Agent selection → virtual → original pi-ai/credentials → Mock HTTP/SSE",
    isolation: {
      profileAccess: false,
      persistentSession: false,
      globalDefaultService: false,
      externalModelCalls: false,
      nativeOriginalProvider: true,
      nativeCredentialProvider: true,
    },
    catalog,
    evidence,
    cleanup:
      "Agent handles and virtual adapter disposed; original provider list restored; temporary fixture and Mock closed in finally",
  };
} finally {
  await fixture.cleanup();
  await gateway.close();
}
console.log(JSON.stringify(report, null, 2));
