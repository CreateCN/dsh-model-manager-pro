import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const preload = new URL("../fixtures/host-cli-stream.mjs", import.meta.url);

function runCli(scenario?: string) {
  const args = ["--experimental-strip-types"];
  if (scenario !== undefined) args.push("--import", preload.href);
  args.push("scripts/verify-host.ts");
  return spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...process.env, P01_CLI_TEST_STREAM: scenario ?? "" },
    encoding: "utf8",
    timeout: 10_000,
  });
}

for (const [scenario, diagnostic] of [
  ["error", /Mock verification requires a normal stop/],
  ["aborted", /Mock verification requires a normal stop/],
  ["truncated", /Mock verification requires complete text/],
  ["unclosed", /Mock verification requires a complete text block/],
  ["wrong-index", /Mock verification requires matching text block indices/],
] as const) {
  test(`Host verification CLI exits nonzero for ${scenario} output`, () => {
    const result = runCli(scenario);
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, diagnostic);
    assert.equal(result.stdout, "");
  });
}

for (const scenario of [undefined, "split"]) {
  test(`Host verification CLI accepts complete text (${scenario ?? "native Mock"})`, () => {
    const result = runCli(scenario);
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const report = JSON.parse(result.stdout);
    assert.deepEqual(report.chunks.at(-1), {
      type: "finish",
      reason: { kind: "stop" },
    });
    assert.equal(report.cleanup, "original provider list restored");
  });
}
