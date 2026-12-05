import type { Context } from "@deepseek-ai/cordis";
import { LlmAdapter, LlmError, resolveRetryPolicy } from "@deepseek-ai/dsh-llm";
import { ReasoningEffortId } from "@deepseek-ai/dsh-llm/brand";
import { freezeMessage } from "@deepseek-ai/dsh-llm/message";
import type {
  GenerateOptions,
  LlmResolvedModelInfo,
  PreparedAdapterCall,
  PreparedLlmCall,
  StreamChunk,
} from "@deepseek-ai/dsh-llm";

export const name = "dsh-model-manager-p03";
export const inject = ["llm"];
export interface Config {
  provider: string;
  model: string;
}
const efforts = ["medium", "high", "xhigh"] as const;

// Fixed M0 fixture: binding all three supported configurations avoids preparing
// against a later Provider generation after the native request was accepted.
export class ParameterDelegation extends LlmAdapter {
  private readonly ctx: Context;
  private readonly target: Readonly<Config>;
  constructor(ctx: Context, target: Config) {
    super();
    this.ctx = ctx;
    this.target = Object.freeze({ ...target });
  }
  override providerRetryPolicy() {
    return resolveRetryPolicy(
      { mode: "normal", maxRetries: 0 },
      "p03.retryPolicy",
    );
  }
  override async listModels(provider: string) {
    return [
      {
        provider,
        id: "p03-virtual",
        name: "P03 Parameter VirtualModel (Mock)",
        inputModalities: ["text" as const],
      },
    ];
  }
  override async resolveModel(
    provider: string,
    model: string,
    signal?: AbortSignal,
  ): Promise<LlmResolvedModelInfo> {
    return (await this.prepareCall(provider, model, signal)).model;
  }
  override async prepareCall(
    provider: string,
    model: string,
    signal?: AbortSignal,
  ): Promise<PreparedAdapterCall> {
    signal?.throwIfAborted();
    if (model !== "p03-virtual")
      throw new LlmError("Unknown P03 virtual model", "UNKNOWN_MODEL");
    const calls = new Map<string, PreparedLlmCall>();
    for (const effort of efforts) {
      calls.set(
        effort,
        await this.ctx.llm.prepareCall(
          {
            ...this.target,
            reasoningEffort: ReasoningEffortId(effort),
            maxTokens: 256,
          },
          signal,
        ),
      );
    }
    const windows = [...calls.values()].map(
      (call) => call.context?.contextWindow,
    );
    if (windows.some((value) => value === undefined))
      throw new LlmError(
        "P03 requires known upstream context",
        "INVALID_CONFIG",
      );
    const info: LlmResolvedModelInfo = {
      ...(await this.listModels(provider))[0]!,
      context: {
        contextWindow: Math.min(
          ...windows.filter((value): value is number => value !== undefined),
        ),
      },
      defaultMaxTokens: 256,
      reasoning: {
        efforts: efforts.map((effort) => ({
          id: ReasoningEffortId(effort),
          name: `${effort} (fixture)`,
        })),
        defaultEffort: ReasoningEffortId("high"),
      },
    };
    // The fixed Chat Completions fixture intentionally publishes no dynamic
    // system/tool update capability. Native histories are projected before dispatch.
    return { model: info, stream: (options) => this.delegate(options, calls) };
  }
  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const prepared = await this.prepareCall(
      options.provider,
      options.model,
      options.signal,
    );
    yield* prepared.stream(options);
  }
  private async *delegate(
    options: GenerateOptions,
    calls: Map<string, PreparedLlmCall>,
  ): AsyncIterable<StreamChunk> {
    if (
      options.temperature !== undefined ||
      options.stop !== undefined ||
      (options.maxTokens !== undefined && options.maxTokens !== 256)
    ) {
      throw new LlmError(
        "P03 fixture supports only fixed generation controls",
        "UNSUPPORTED_OPTION",
      );
    }
    const call = calls.get(options.reasoningEffort ?? "high");
    if (!call)
      throw new LlmError(
        "Unsupported P03 effort",
        "UNSUPPORTED_REASONING_EFFORT",
      );
    const messages = options.messages.map((message) => {
      if (
        message.role !== "assistant" ||
        message.source.provider !== name ||
        message.source.model !== "p03-virtual"
      )
        return message;
      const replay = message.source.replayState;
      if (
        !record(replay) ||
        !record(replay.response) ||
        !record(replay.response.p03Delegate)
      )
        return message;
      const owned = replay.response.p03Delegate;
      if (
        owned.version !== 1 ||
        owned.provider !== this.target.provider ||
        owned.model !== this.target.model
      )
        return message;
      return freezeMessage({
        ...message,
        source: {
          kind: "model" as const,
          ...this.target,
          replayState: {
            response: owned.response,
            ...(Array.isArray(replay.blocks) ? { blocks: replay.blocks } : {}),
          },
        },
      });
    });
    const forwarded = { ...options, ...call.config, messages };
    for await (const chunk of call.stream(forwarded)) {
      options.signal?.throwIfAborted();
      if (chunk.type === "finish" && chunk.replayState !== undefined) {
        yield {
          ...chunk,
          replayState: {
            ...chunk.replayState,
            response: {
              p03Delegate: {
                version: 1,
                ...this.target,
                response: chunk.replayState.response,
              },
            },
          },
        };
      } else {
        yield chunk;
      }
    }
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function apply(ctx: Context, config: Config) {
  if (!config.provider || !config.model || config.provider === name)
    throw new Error("P03 requires a distinct original Provider and model");
  ctx.llm.registerAdapter([name], new ParameterDelegation(ctx, config));
}
