// Live Host gets the actual virtual adapter. Its original Provider and synthetic
// credential service live in a separate Context, never replacing user services.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { ParameterDelegation } from "../../../dist/src/host/p03.js";
import { createP03Fixture } from "../p03-original-provider.ts";
import { startP03Gateway } from "../p03-gateway.ts";
export const inject = ["llm"];
export async function apply(ctx) {
  const output = new URL(
    "../../../.agents/p03-live-host.json",
    import.meta.url,
  );
  const report = {
    probe: "P03 live Host → isolated original pi-ai/credential provider",
    observedAt: new Date().toISOString(),
    node: process.version,
  };
  const provider = "dsh-model-manager-p03";
  let fixture;
  let registration;
  const gateway = await startP03Gateway();
  try {
    const controller = ctx.get("sessionController");
    const settings = ctx.get("settings");
    assert.ok(controller && settings);
    const hash = (value) =>
      createHash("sha256").update(JSON.stringify(value)).digest("hex");
    async function snapshot() {
      const catalog = await controller.modelCatalog();
      const namespaces = new Set(
        ctx.llm.listConfigurableProviders().map((e) => e.settingsNs),
      );
      const values = settings
        .describe({ redactSecrets: true })
        .filter((e) => namespaces.has(e.ns))
        .map(({ ns, value, base, user }) => ({ ns, value, base, user }))
        .sort((a, b) => a.ns.localeCompare(b.ns));
      return {
        catalog,
        hashes: {
          providerSettingsSha256: hash(values),
          originalCatalogSha256: hash(
            catalog.groups.filter((g) => g.id !== provider),
          ),
          defaultSelectionSha256: hash(catalog.default),
        },
      };
    }
    const before = await snapshot();
    assert.ok(!before.catalog.groups.some((g) => g.id === provider));
    const installation = (
      await readFile(
        new URL("../../../.agents/p03-installation.txt", import.meta.url),
        "utf8",
      )
    ).trim();
    fixture = await createP03Fixture(gateway.endpoint, installation);
    gateway.expectKey(fixture.initialKey);
    registration = ctx.llm.registerAdapter(
      [provider],
      new ParameterDelegation(fixture.ctx, {
        provider: "p03-original",
        model: "p03-wire-model",
      }),
    );
    const mounted = await snapshot();
    assert.deepEqual(mounted.hashes, before.hashes);
    const nativeGroup = mounted.catalog.groups.find((g) => g.id === provider);
    assert.ok(nativeGroup);
    assert.deepEqual(
      nativeGroup.models[0].reasoning.efforts.map((e) => e.id),
      ["medium", "high", "xhigh"],
    );
    const runs = [];
    for (const effort of ["medium", "high", "xhigh"]) {
      const call = await ctx.llm.prepareCall({
        provider,
        model: "p03-virtual",
        reasoningEffort: effort,
      });
      const chunks = await Array.fromAsync(
        call.stream({
          ...call.config,
          messages: [
            {
              role: "user",
              content: [{ type: "text", text: "P03 synthetic live probe" }],
            },
          ],
        }),
      );
      const finish = chunks.at(-1);
      assert.equal(finish?.reason?.kind, "stop");
      assert.equal(
        chunks
          .filter((c) => c.type === "text-delta")
          .map((c) => c.text)
          .join(""),
        "P03 text ready.",
      );
      const wire = gateway.requests.at(-1);
      assert.equal(wire.body.model, "p03-wire-model");
      assert.equal(wire.body.reasoning_effort, effort);
      assert.equal(wire.authenticated, true);
      runs.push({ selection: call.config, chunks, wire });
    }
    Object.assign(report, {
      nativeGroup,
      runs,
      preservation: { ...before.hashes, matchesDuringMount: true },
      originalProviderIsolation:
        "separate Context; real pi-ai and credentials-local with synthetic secret only",
    });
    registration();
    registration = undefined;
    const after = await snapshot();
    assert.deepEqual(after.hashes, before.hashes);
    Object.assign(report, {
      cleanup: {
        ...after.hashes,
        matchesBaseline: true,
        virtualAbsent: !after.catalog.groups.some((g) => g.id === provider),
      },
      passed: true,
    });
  } catch (error) {
    Object.assign(report, {
      passed: false,
      error: { name: error.name, message: error.message },
    });
    throw error;
  } finally {
    registration?.();
    await fixture?.cleanup();
    await gateway.close();
    await writeFile(output, JSON.stringify(report, null, 2));
  }
}
