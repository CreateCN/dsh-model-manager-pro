import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface CapturedRequest {
  method: string | undefined;
  url: string | undefined;
  headers: Record<string, string | string[] | undefined>;
  body: Record<string, unknown>;
}

export type GatewayMode =
  | "normal"
  | "truncated"
  | "http-error"
  | "malformed"
  | "length";

// Real loopback HTTP/SSE peer, not a replacement for Host or Adapter methods.
export async function startMockGateway(mode: GatewayMode = "normal") {
  const requests: CapturedRequest[] = [];
  const server = createServer(async (req, res) => {
    try {
      const parts: Buffer[] = [];
      for await (const part of req) parts.push(Buffer.from(part));
      const body = JSON.parse(Buffer.concat(parts).toString("utf8")) as Record<
        string,
        unknown
      >;
      requests.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body,
      });
      if (mode === "http-error") {
        res.writeHead(503).end("synthetic failure");
        return;
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      if (mode === "malformed") {
        res.end("data: {not-json}\n\n");
        return;
      }
      const event = (
        delta: Record<string, unknown>,
        finish_reason: string | null = null,
      ) =>
        `data: ${JSON.stringify({ id: "p02-response", object: "chat.completion.chunk", model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\r\n\r\n`;
      // Split across a JSON token to force transport framing, then emit two text deltas.
      const first = event({ role: "assistant", content: "P02 " });
      res.write(first.slice(0, 12));
      setImmediate(() => {
        if (res.destroyed) return;
        res.write(first.slice(12));
        res.write(event({ content: `${String(body.model)} ready.` }));
        if (mode === "truncated") {
          res.end();
          return;
        }
        res.end(
          event({}, mode === "length" ? "length" : "stop") +
            "data: [DONE]\r\n\r\n",
        );
      });
    } catch {
      res.writeHead(400).end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  return {
    endpoint: `http://127.0.0.1:${address.port}`,
    requests,
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}
