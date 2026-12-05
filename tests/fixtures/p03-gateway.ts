import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface P03WireRequest {
  method: string | undefined;
  url: string | undefined;
  body: Record<string, unknown>;
  userAgent: string | undefined;
  authenticated: boolean;
}
export type P03GatewayMode = "normal" | "http-error" | "hang";

/** Real local Chat Completions peer. Secret values are checked, never recorded. */
export async function startP03Gateway(mode: P03GatewayMode = "normal") {
  const requests: P03WireRequest[] = [];
  let expectedKey = "p03-synthetic-key-one";
  let received!: () => void;
  const firstRequest = new Promise<void>((resolve) => {
    received = resolve;
  });
  const server = createServer(async (req, res) => {
    try {
      const parts: Buffer[] = [];
      for await (const part of req) parts.push(Buffer.from(part));
      const body = JSON.parse(Buffer.concat(parts).toString("utf8")) as Record<
        string,
        unknown
      >;
      const authenticated =
        req.headers.authorization === `Bearer ${expectedKey}`;
      requests.push({
        method: req.method,
        url: req.url,
        body,
        userAgent: req.headers["user-agent"],
        authenticated,
      });
      received();
      if (!authenticated) {
        res.writeHead(401).end(
          JSON.stringify({
            error: { message: "P03 synthetic authentication failure" },
          }),
        );
        return;
      }
      if (mode === "http-error") {
        res.writeHead(503).end(
          JSON.stringify({
            error: { message: "P03 synthetic upstream failure" },
          }),
        );
        return;
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      if (mode === "hang") {
        res.write(": awaiting cancellation\n\n");
        return;
      }
      const event = (
        delta: Record<string, unknown>,
        finish_reason: string | null = null,
      ) =>
        `data: ${JSON.stringify({ id: "p03-completion", object: "chat.completion.chunk", created: 1, model: "p03-wire-model", choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const hasToolResult = messages.some(
        (m: unknown) =>
          typeof m === "object" &&
          m !== null &&
          "role" in m &&
          m.role === "tool",
      );
      const wantsTool =
        Array.isArray(body.tools) && body.tools.length > 0 && !hasToolResult;
      res.write(event({ role: "assistant" }));
      if (wantsTool) {
        res.write(
          event({
            tool_calls: [
              {
                index: 0,
                id: "call_p03_add",
                type: "function",
                function: { name: "p03_add", arguments: '{"a":2,' },
              },
            ],
          }),
        );
        res.write(
          event({
            tool_calls: [{ index: 0, function: { arguments: '"b":3}' } }],
          }),
        );
        res.write(event({}, "tool_calls"));
      } else {
        res.write(event({ content: "P03 " }));
        res.write(
          event({ content: hasToolResult ? "tool result 5." : "text ready." }),
        );
        res.write(event({}, "stop"));
      }
      res.end(
        `data: ${JSON.stringify({ id: "p03-completion", object: "chat.completion.chunk", created: 1, model: "p03-wire-model", choices: [], usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 } })}\n\ndata: [DONE]\n\n`,
      );
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  return {
    endpoint: `http://127.0.0.1:${address.port}/v1`,
    requests,
    firstRequest,
    expectKey(value: string) {
      expectedKey = value;
    },
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}
