// Fault injection at the public SDK prepared-call boundary, child process only.
// Production code has no test flags and never loads this preload by itself.
import { LlmRuntime } from "@deepseek-ai/dsh-llm";

const prepareCall = LlmRuntime.prototype.prepareCall;
LlmRuntime.prototype.prepareCall = async function (...args) {
  const prepared = await prepareCall.apply(this, args);
  const scenario = process.env.P01_CLI_TEST_STREAM;
  return {
    ...prepared,
    async *stream() {
      if (
        ["truncated", "unclosed", "wrong-index", "split"].includes(scenario)
      ) {
        const fragments =
          scenario === "truncated" ? ["P01 Mock"] : ["P01 ", "Mock ", "ready."];
        yield { type: "block-start", index: 0, blockType: "text" };
        for (const text of fragments)
          yield { type: "text-delta", index: 0, text };
        if (scenario !== "unclosed") {
          yield {
            type: "block-end",
            index: scenario === "wrong-index" ? 1 : 0,
            block: { type: "text", text: fragments.join("") },
          };
        }
        yield { type: "finish", reason: { kind: "stop" } };
        return;
      }
      const aborted = scenario === "aborted";
      yield {
        type: "finish",
        reason: {
          kind: aborted ? "aborted" : "error",
          failure: {
            code: aborted ? "ABORTED" : "TRANSPORT",
            message: "Synthetic stream failure",
          },
        },
      };
    },
  };
};
