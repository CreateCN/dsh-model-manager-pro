// Disposable real-Host verification. No credential values or user messages are read.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { apply as mountP02 } from "../../../dist/src/host/p02.js";
import { startMockGateway } from "../p02-gateway.ts";

export const inject = ["llm"];
export async function apply(ctx) {
  const output = new URL(
    "../../../.agents/p02-live-host.json",
    import.meta.url,
  );
  const record = {
    probe: "P02 real Host",
    observedAt: new Date().toISOString(),
    node: process.version,
  };
  try {
    const controller = ctx.get("sessionController");
    const settings = ctx.get("settings");
    assert.ok(controller && settings);
    const hash = (value) =>
      createHash("sha256").update(JSON.stringify(value)).digest("hex");
    async function snapshot() {
      const catalog = await controller.modelCatalog();
      const namespaces = new Set(
        ctx.llm.listConfigurableProviders().map((entry) => entry.settingsNs),
      );
      const projected = settings
        .describe({ redactSecrets: true })
        .filter((entry) => namespaces.has(entry.ns))
        .map(({ ns, value, base, user }) => ({ ns, value, base, user }))
        .sort((a, b) => a.ns.localeCompare(b.ns));
      return {
        catalog,
        hashes: {
          providerSettingsSha256: hash(projected),
          originalCatalogSha256: hash(
            catalog.groups.filter(
              (group) => group.id !== "dsh-model-manager-p02",
            ),
          ),
          defaultSelectionSha256: hash(catalog.default),
        },
      };
    }
    const before = await snapshot();
    assert.ok(
      !before.catalog.groups.some(
        (group) => group.id === "dsh-model-manager-p02",
      ),
    );
    const gateway = await startMockGateway();
    const fixture = ctx.plugin({
      name: "p02-disposable-adapter",
      apply: (child) => mountP02(child, { endpoint: gateway.endpoint }),
    });
    try {
      await fixture;
      const mounted = await snapshot();
      assert.deepEqual(mounted.hashes, before.hashes);
      const nativeGroup = mounted.catalog.groups.find(
        (group) => group.id === "dsh-model-manager-p02",
      );
      assert.ok(nativeGroup);
      assert.ok(
        !mounted.catalog.failures.some(
          (failure) => failure.provider === "dsh-model-manager-p02",
        ),
      );
      const model = nativeGroup.models.find(
        (entry) => entry.id === "p02-virtual",
      );
      assert.deepEqual(
        model.reasoning.efforts.map((entry) => entry.id),
        ["medium", "high", "xhigh"],
      );
      assert.equal(model.reasoning.defaultEffort, "high");
      const runs = [];
      for (const effort of ["medium", "high", "xhigh"]) {
        const call = await ctx.llm.prepareCall({
          provider: "dsh-model-manager-p02",
          model: "p02-virtual",
          reasoningEffort: effort,
        });
        const chunks = await Array.fromAsync(
          call.stream({
            ...call.config,
            messages: [
              {
                role: "user",
                content: [{ type: "text", text: "P02 synthetic Host probe" }],
              },
            ],
          }),
        );
        assert.deepEqual(chunks.at(-1), {
          type: "finish",
          reason: { kind: "stop" },
        });
        const text = chunks
          .filter((chunk) => chunk.type === "text-delta")
          .map((chunk) => chunk.text)
          .join("");
        assert.equal(text, `P02 p02-model-${effort} ready.`);
        assert.deepEqual(chunks.at(-2), {
          type: "block-end",
          index: 0,
          block: { type: "text", text },
        });
        const wire = gateway.requests.at(-1);
        assert.equal(wire.body.model, `p02-model-${effort}`);
        assert.deepEqual(Object.keys(wire.body).sort(), [
          "max_tokens",
          "messages",
          "model",
          "stream",
        ]);
        runs.push({ selection: call.config, chunks, wire });
      }
      Object.assign(record, {
        nativeGroup,
        runs,
        preservation: { ...before.hashes, matchesDuringMount: true },
      });
    } finally {
      await fixture.dispose();
      await gateway.close();
    }
    const after = await snapshot();
    assert.deepEqual(after.hashes, before.hashes);
    assert.ok(
      !after.catalog.groups.some(
        (group) => group.id === "dsh-model-manager-p02",
      ),
    );
    Object.assign(record, {
      cleanup: { ...after.hashes, matchesBaseline: true, mockAbsent: true },
      passed: true,
    });
  } catch (error) {
    Object.assign(record, {
      passed: false,
      error: { name: error.name, message: error.message, stack: error.stack },
    });
    await writeFile(output, JSON.stringify(record, null, 2));
    throw error;
  }
  await writeFile(output, JSON.stringify(record, null, 2));
}
