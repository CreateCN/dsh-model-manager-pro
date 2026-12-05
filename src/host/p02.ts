import type { Context } from "@deepseek-ai/cordis";
import { LlmAdapter, LlmError } from "@deepseek-ai/dsh-llm";
import { ReasoningEffortId } from "@deepseek-ai/dsh-llm/brand";
import type { GenerateOptions, StreamChunk } from "@deepseek-ai/dsh-llm";
import { streamP02Chat } from "../adapters/p02-chat.ts";

export const name = "dsh-model-manager-p02";
export const inject = ["llm"];

export interface Config {
  endpoint: string;
}

class IdRoutingAdapter extends LlmAdapter {
  private readonly endpoint: string;
  constructor(endpoint: string) {
    super();
    this.endpoint = endpoint;
  }
  override async listModels(provider: string) {
    return [
      {
        provider,
        id: "p02-virtual",
        name: "P02 VirtualModel (local Mock)",
        inputModalities: ["text" as const],
      },
    ];
  }

  override async resolveModel(
    provider: string,
    model: string,
    signal?: AbortSignal,
  ) {
    signal?.throwIfAborted();
    if (model !== "p02-virtual")
      throw new LlmError("Unknown P02 fixture model", "UNKNOWN_MODEL");
    return {
      ...(await this.listModels(provider))[0]!,
      context: { contextWindow: 8192 },
      defaultMaxTokens: 256,
      reasoning: {
        efforts: [
          { id: ReasoningEffortId("medium"), name: "Medium (fixture)" },
          { id: ReasoningEffortId("high"), name: "High (fixture)" },
          { id: ReasoningEffortId("xhigh"), name: "XHigh (fixture)" },
        ],
        defaultEffort: ReasoningEffortId("high"),
      },
    };
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    await this.resolveModel(options.provider, options.model, options.signal);
    const models: Record<string, string> = {
      medium: "p02-model-medium",
      high: "p02-model-high",
      xhigh: "p02-model-xhigh",
    };
    const model = models[options.reasoningEffort ?? "high"];
    if (!model)
      throw new LlmError("Unknown P02 effort", "UNSUPPORTED_REASONING_EFFORT");
    yield* streamP02Chat(this.endpoint, model, options);
  }
}

export function apply(ctx: Context, config: Config) {
  const endpoint = new URL(config.endpoint);
  if (
    endpoint.protocol !== "http:" ||
    endpoint.hostname !== "127.0.0.1" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    endpoint.pathname !== "/"
  ) {
    throw new Error("P02 requires a loopback HTTP origin");
  }
  ctx.llm.registerAdapter([name], new IdRoutingAdapter(endpoint.origin));
}
