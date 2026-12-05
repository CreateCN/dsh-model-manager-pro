import { attributionHeaders, LlmError } from "@deepseek-ai/dsh-llm";
import type { GenerateOptions, StreamChunk } from "@deepseek-ai/dsh-llm";

// Deliberately bounded text-only M0 transport, not the product protocol adapter.
export async function* streamP02Chat(
  endpoint: string,
  model: string,
  options: GenerateOptions,
): AsyncIterable<StreamChunk> {
  const messages: { role: string; content: string }[] = [];
  if (options.system !== undefined)
    messages.push({ role: "system", content: options.system });
  for (const message of options.messages) {
    if (
      message.role === "tool" ||
      message.content.some((block) => block.type !== "text")
    ) {
      throw new LlmError(
        "P02 supports only text messages",
        "UNSUPPORTED_OPTION",
      );
    }
    messages.push({
      role: message.role,
      content: message.content
        .map((block) => (block.type === "text" ? block.text : ""))
        .join(""),
    });
  }
  if (
    options.tools?.length ||
    options.toolHistory?.tools.length ||
    options.toolHistory?.updates.length
  ) {
    throw new LlmError("P02 does not implement tools", "UNSUPPORTED_OPTION");
  }
  options.signal?.throwIfAborted();
  const response = await fetch(new URL("/v1/chat/completions", endpoint), {
    method: "POST",
    headers: { ...attributionHeaders(), "content-type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      ...(options.maxTokens === undefined
        ? {}
        : { max_tokens: options.maxTokens }),
      ...(options.temperature === undefined
        ? {}
        : { temperature: options.temperature }),
      ...(options.stop === undefined ? {} : { stop: options.stop }),
    }),
    redirect: "error",
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new LlmError(`P02 Mock HTTP ${response.status}`, "TRANSPORT");
  }
  if (
    !response.body ||
    !response.headers.get("content-type")?.startsWith("text/event-stream")
  ) {
    await response.body?.cancel();
    throw new LlmError("P02 expected an SSE response", "TRANSPORT");
  }
  let text = "";
  let started = false;
  let ended: "stop" | "length" | undefined;
  for await (const data of sseData(response.body, options.signal)) {
    options.signal?.throwIfAborted();
    if (data === "[DONE]") {
      if (!started || ended === undefined)
        throw new LlmError("P02 incomplete stream", "TRANSPORT");
      yield { type: "block-end", index: 0, block: { type: "text", text } };
      options.signal?.throwIfAborted();
      yield {
        type: "finish",
        reason: { kind: ended === "length" ? "max-tokens" : "stop" },
      };
      return;
    }
    let event: unknown;
    try {
      event = JSON.parse(data);
    } catch {
      throw new LlmError("P02 malformed SSE JSON", "TRANSPORT");
    }
    if (
      !isRecord(event) ||
      !Array.isArray(event.choices) ||
      event.choices.length !== 1
    ) {
      throw new LlmError("P02 invalid stream choices", "TRANSPORT");
    }
    const choice: unknown = event.choices[0];
    if (
      !isRecord(choice) ||
      choice.index !== 0 ||
      !isRecord(choice.delta) ||
      ended !== undefined
    ) {
      throw new LlmError("P02 invalid stream choice", "TRANSPORT");
    }
    const delta = choice.delta;
    if (
      delta.tool_calls !== undefined ||
      delta.function_call !== undefined ||
      delta.reasoning_content !== undefined
    ) {
      throw new LlmError(
        "P02 expected a text-only response",
        "UNSUPPORTED_OPTION",
      );
    }
    if (delta.content !== undefined && delta.content !== null) {
      if (typeof delta.content !== "string")
        throw new LlmError("P02 invalid text delta", "TRANSPORT");
      if (delta.content.length > 0) {
        if (!started) {
          started = true;
          yield { type: "block-start", index: 0, blockType: "text" };
          options.signal?.throwIfAborted();
        }
        text += delta.content;
        yield { type: "text-delta", index: 0, text: delta.content };
      }
    }
    if (choice.finish_reason !== undefined && choice.finish_reason !== null) {
      if (
        choice.finish_reason !== "stop" &&
        choice.finish_reason !== "length"
      ) {
        throw new LlmError("P02 unsupported finish reason", "TRANSPORT");
      }
      ended = choice.finish_reason;
    }
  }
  throw new LlmError("P02 truncated SSE stream", "TRANSPORT");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function* sseData(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data: string[] = [];
  let eventSize = 0;
  try {
    while (true) {
      signal?.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);
        eventSize += line.length;
        if (eventSize > 65_536)
          throw new LlmError(
            "P02 SSE event exceeds fixture limit",
            "TRANSPORT",
          );
        if (line === "") {
          if (data.length) yield data.join("\n");
          data = [];
          eventSize = 0;
        } else if (line.startsWith("data:")) {
          data.push(line.slice(5).replace(/^ /, ""));
        }
      }
      if (buffer.length > 65_536)
        throw new LlmError("P02 SSE line exceeds fixture limit", "TRANSPORT");
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}
