import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { StreamChunk } from "@deepseek-ai/dsh-llm";
import * as p02 from "../src/host/p02.ts";
import { startMockGateway } from "../tests/fixtures/p02-gateway.ts";

/**
 * Installation-specific evidence probe, not a shipped plugin dependency.
 * Prerequisites: Node 24, npm ci --ignore-scripts, and DSH_INSTALL_DIR pointing
 * to the currently installed @deepseek-ai/dsh 0.2.2-rc.5 package directory.
 * Example: "$DSH_NODE_EXECUTABLE" --experimental-strip-types scripts/p02-native-selection.ts
 *
 * All Agent, Session, projection, prompt, tools and loop implementations below
 * come from that installation. No controller/default-model/persistence service
 * is mounted: the public Agent.model.select records only this in-memory Session.
 * No user profile or live session is opened. HTTP goes only to the local Mock.
 */
const installDir = process.env.DSH_INSTALL_DIR;
assert.ok(installDir, "DSH_INSTALL_DIR must name the pinned installation");
assert.equal(process.versions.node.split(".")[0], "24", "Node 24 is required");
const installed = createRequire(join(installDir, "package.json"));
const manifest = JSON.parse(
  await readFile(join(installDir, "package.json"), "utf8"),
) as { name: string; version: string };
assert.equal(manifest.name, "@deepseek-ai/dsh");
assert.equal(manifest.version, "0.2.2-rc.5");

const loaded: { name: string; entry: string; version: string }[] = [];
async function native(name: string) {
  const entry = installed.resolve(name);
  const info = installed(`${name}/package.json`) as { version: string };
  assert.equal(
    info.version,
    name === "@deepseek-ai/cordis" ? "4.1.0" : manifest.version,
  );
  loaded.push({ name, entry, version: info.version });
  return import(pathToFileURL(entry).href);
}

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

const { Context } = await native("@deepseek-ai/cordis");
const llm = await native("@deepseek-ai/dsh-llm");
const session = await native("@deepseek-ai/dsh-session");
const ctx = new Context();
const gateway = await startMockGateway();
const evidence: unknown[] = [];
let report: unknown;
let handle;
try {
  for (const name of [
    "@deepseek-ai/dsh-session",
    "@deepseek-ai/dsh-session-projection",
    "@deepseek-ai/dsh-agent",
    "@deepseek-ai/dsh-llm",
    "@deepseek-ai/dsh-system-prompt",
    "@deepseek-ai/dsh-tools",
    "@deepseek-ai/dsh-tool-executor-native",
    "@deepseek-ai/dsh-agent-loop",
  ]) {
    const module = await native(name);
    await ctx.plugin(module.default ?? module);
  }
  assert.equal(ctx.get("sessionPersistence"), undefined);
  assert.equal(ctx.get("agentDefaultModel"), undefined);
  assert.equal(ctx.get("sessionController"), undefined);
  const baselineProviders = ctx.llm.listProviders();
  const mounted = ctx.plugin(p02, { endpoint: gateway.endpoint });
  await mounted;
  const catalog = await ctx.llm.listModels(p02.name);
  const metadata = await ctx.llm.resolveModelInfo(p02.name, "p02-virtual");
  assert.deepEqual(
    catalog.map((model: { id: string }) => model.id),
    ["p02-virtual"],
  );
  assert.deepEqual(
    metadata.reasoning.efforts.map((effort: { id: string }) => effort.id),
    ["medium", "high", "xhigh"],
  );
  assert.equal(metadata.reasoning.defaultEffort, "high");

  const events: ObservedEvent[] = [];
  const frames: ObservedFrame[] = [];
  const sessionId = session.SessionId(`p02-native-selection-${randomUUID()}`);
  handle = await ctx.agents.create({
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
    },
  });
  const agent = handle.agent;
  assert.equal(agent.model.current(), undefined);

  for (const [effort, expectedWireModel] of [
    ["medium", "p02-model-medium"],
    ["high", "p02-model-high"],
    ["xhigh", "p02-model-xhigh"],
  ] as const) {
    const eventStart = events.length;
    const frameStart = frames.length;
    const requestStart = gateway.requests.length;
    const lastUsed = agent.model.current() ?? null;
    const selected = {
      provider: p02.name,
      model: "p02-virtual",
      reasoningEffort: llm.ReasoningEffortId(effort),
    };
    // Same public Agent seam used by SessionCommands.selectModel, without its
    // agentDefaultModel.saveSelection side effect. Validation remains native.
    await ctx.llm.resolveCallConfig(selected);
    agent.model.select(selected);
    assert.deepEqual(agent.model.current(), selected);
    const selectedBefore = ctx.sessionProjections.snapshot(agent.session, [
      "modelSelection",
    ]);
    assert.deepEqual(selectedBefore.values.modelSelection, {
      lastUsed,
      next: selected,
    });
    const selectionEvent = events.at(-1);
    assert.equal(selectionEvent?.type, "model/selection");
    assert.deepEqual(selectionEvent?.data, selected);

    agent.followup(
      llm.createUserMessage({
        content: [{ type: "text", text: `P02 native ${effort} evidence` }],
        source: { kind: "user" },
      }),
    );
    const timeout = setTimeout(
      () => agent.cancel({ kind: "user", reason: "P02 probe deadline" }),
      15_000,
    );
    try {
      await agent.whenIdle();
    } finally {
      clearTimeout(timeout);
    }
    assert.equal(agent.status, "idle");
    assert.equal(
      gateway.requests.length,
      requestStart + 1,
      JSON.stringify({
        toolHistory: agent.session.toolHistory(),
        events: events.slice(eventStart),
        frames: frames.slice(frameStart),
      }),
    );
    const http = gateway.requests[requestStart]!;
    assert.equal(http.method, "POST");
    assert.equal(http.url, "/v1/chat/completions");
    assert.match(String(http.headers["content-type"]), /^application\/json/);
    assert.equal(http.headers.authorization, undefined);
    assert.match(
      String(http.headers["user-agent"]),
      /^deepseek-harness\/0\.2\.2-rc\.5 /,
    );
    assert.equal(http.body.model, expectedWireModel);
    assert.equal(http.body.stream, true);
    assert.equal(http.body.reasoning_effort, undefined);
    assert.equal(http.body.max_tokens, 256);
    assert.ok(Array.isArray(http.body.messages));
    assert.ok(
      http.body.messages.some(
        (message: { role: string; content: unknown }) =>
          message.role === "user" &&
          JSON.stringify(message.content).includes(
            `P02 native ${effort} evidence`,
          ),
      ),
    );

    const turnEvents = events.slice(eventStart);
    const headerEvent = turnEvents.find(
      (event) => event.type === "request/header",
    );
    assert.ok(
      headerEvent,
      "Real loop must record request/header for each changed effort",
    );
    const header = agent.session.requestHeader();
    assert.equal(header.config.provider, p02.name);
    assert.equal(header.config.model, "p02-virtual");
    assert.equal(header.config.reasoningEffort, effort);
    assert.deepEqual(agent.model.current(), selected);
    const assistantEvent = turnEvents.find(
      (event) => event.type === "assistant/message",
    );
    assert.ok(assistantEvent);
    const turnEnd = turnEvents.find((event) => event.type === "turn/end");
    assert.ok(turnEnd);
    assert.equal(
      (turnEnd.data as { reason: { kind: string } }).reason.kind,
      "completed",
    );

    const turnFrames = frames.slice(frameStart);
    assert.equal(turnFrames[0]?.type, "start");
    const end = turnFrames.at(-1);
    assert.ok(end?.type === "end");
    assert.equal(end.outcome.kind, "committed");
    assert.equal(end.outcome.eventType, "assistant/message");
    const chunkFrames = turnFrames.filter((frame) => frame.type === "chunk");
    assert.deepEqual(
      chunkFrames.map((frame) => frame.index),
      chunkFrames.map((_, index) => index),
    );
    assert.equal(end.index, chunkFrames.length);
    assert.ok(turnFrames.every((frame) => frame.attemptId === end.attemptId));
    const chunks = chunkFrames.map((frame) => frame.chunk);
    const finish = chunks.at(-1);
    assert.ok(finish?.type === "finish");
    assert.equal(finish.reason.kind, "stop");
    const text = chunks
      .filter((chunk) => chunk.type === "text-delta")
      .map((chunk) => chunk.text)
      .join("");
    assert.equal(text, `P02 ${expectedWireModel} ready.`);
    const start = chunks.find((chunk) => chunk.type === "block-start");
    const blockEnd = chunks.find((chunk) => chunk.type === "block-end");
    assert.ok(start?.type === "block-start" && start.blockType === "text");
    assert.ok(blockEnd?.type === "block-end");
    assert.equal(start.index, blockEnd.index);
    assert.deepEqual(blockEnd.block, { type: "text", text });
    const selectedAfter = ctx.sessionProjections.snapshot(agent.session, [
      "modelSelection",
    ]);
    assert.deepEqual(selectedAfter.values.modelSelection, {
      lastUsed: selected,
      next: selected,
    });
    evidence.push({
      effort,
      selected: agent.model.current(),
      selectedBefore,
      selectedAfter,
      selectionEvent,
      requestHeaderEvent: headerEvent,
      http,
      frames: turnFrames,
      text,
      assistantEvent,
      turnEnd,
    });
  }

  await handle.dispose();
  handle = undefined;
  assert.equal(ctx.agents.get(sessionId), undefined);
  await mounted.dispose();
  assert.deepEqual(ctx.llm.listProviders(), baselineProviders);
  report = {
    probe: "P02 native Agent selection → real Agent loop → Mock HTTP/SSE",
    installation: {
      name: manifest.name,
      version: manifest.version,
      node: process.version,
      loaded: [...new Map(loaded.map((entry) => [entry.name, entry])).values()],
    },
    seam: "ctx.agents.create / agent.model.select / agent.followup / agent.whenIdle",
    sessionId,
    isolation: {
      memoryOnly: true,
      controllerMounted: false,
      defaultModelServiceMounted: false,
      liveSessionAccess: false,
      profileAccess: false,
      externalModelCalls: false,
    },
    catalog,
    metadata,
    evidence,
    cleanup:
      "Agent disposed; original provider list restored; local Context and Mock closed",
  };
} finally {
  if (handle) await handle.dispose();
  await ctx.fiber.dispose();
  await gateway.close();
}
console.log(JSON.stringify(report, null, 2));
