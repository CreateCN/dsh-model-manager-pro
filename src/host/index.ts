import type { Context } from "@deepseek-ai/cordis";
import { LlmAdapter, LlmError } from "@deepseek-ai/dsh-llm";
import type { GenerateOptions, StreamChunk } from "@deepseek-ai/dsh-llm";

export const name = "dsh-model-manager-p01";
export const inject = ["llm"];

class MockAdapter extends LlmAdapter {
  override async listModels(provider: string) {
    return [
      {
        provider,
        id: "p01-mock",
        name: "P01 Mock (no network)",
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
    if (model !== "p01-mock")
      throw new LlmError("Unknown P01 fixture model", "UNKNOWN_MODEL");
    return {
      ...(await this.listModels(provider))[0]!,
      context: { contextWindow: 8192 },
      defaultMaxTokens: 256,
    };
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    await this.resolveModel(options.provider, options.model, options.signal);
    if (options.tools?.length)
      throw new LlmError(
        "P01 fixture does not implement tool calls",
        "UNSUPPORTED_OPTION",
      );
    if (
      options.stop?.length ||
      options.temperature !== undefined ||
      (options.maxTokens !== undefined && options.maxTokens !== 256)
    ) {
      throw new LlmError(
        "P01 fixture does not implement generation controls",
        "UNSUPPORTED_OPTION",
      );
    }
    options.signal?.throwIfAborted();
    yield { type: "block-start", index: 0, blockType: "text" };
    options.signal?.throwIfAborted();
    yield { type: "text-delta", index: 0, text: "P01 Mock ready." };
    options.signal?.throwIfAborted();
    yield {
      type: "block-end",
      index: 0,
      block: { type: "text", text: "P01 Mock ready." },
    };
    options.signal?.throwIfAborted();
    yield { type: "finish", reason: { kind: "stop" } };
  }
}

export function apply(ctx: Context) {
  ctx.llm.registerAdapter(["dsh-model-manager-p01"], new MockAdapter());
}
