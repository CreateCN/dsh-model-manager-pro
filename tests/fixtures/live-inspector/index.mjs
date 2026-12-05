// Disposable Host probe: only synthetic requests; never reads credential values.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

export const inject = ["llm"];
export async function apply(ctx) {
  const provider = "dsh-model-manager-p01";
  const controller = ctx.get("sessionController");
  assert.ok(controller, "native session controller is mounted");
  const nativeCatalog = await controller.modelCatalog();
  const nativeGroup = nativeCatalog.groups.find(
    (group) => group.id === provider,
  );
  const settings = ctx.get("settings");
  assert.ok(settings, "settings service is mounted");
  const namespaces = new Set(
    ctx.llm.listConfigurableProviders().map((entry) => entry.settingsNs),
  );
  const providerSettings = settings
    .describe({ redactSecrets: true })
    .filter((entry) => namespaces.has(entry.ns))
    .map(({ ns, value, base, user }) => ({ ns, value, base, user }))
    .sort((a, b) => a.ns.localeCompare(b.ns));
  const hash = (value) =>
    createHash("sha256").update(JSON.stringify(value)).digest("hex");
  // Keep hashes only, never raw Provider settings, credential refs, or other model names.
  const snapshot = {
    providerSettingsSha256: hash(providerSettings),
    originalCatalogSha256: hash(
      nativeCatalog.groups.filter((group) => group.id !== provider),
    ),
    defaultSelectionSha256: hash(nativeCatalog.default),
  };
  const baselinePath = new URL(
    "../../../.agents/p01-baseline.json",
    import.meta.url,
  );
  if (!nativeGroup) {
    try {
      await writeFile(baselinePath, JSON.stringify(snapshot, null, 2), {
        flag: "wx",
      });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
      assert.deepEqual(
        snapshot,
        baseline,
        "cleanup restores original Provider settings, catalog and default",
      );
      await writeFile(
        new URL("../../../.agents/p01-cleanup.json", import.meta.url),
        JSON.stringify(
          {
            probe: "P01 cleanup",
            observedAt: new Date().toISOString(),
            ...snapshot,
            matchesBaseline: true,
            mockAbsent: true,
          },
          null,
          2,
        ),
      );
    }
    return;
  }
  const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
  assert.deepEqual(
    snapshot,
    baseline,
    "original Provider settings, catalog and default selection unchanged",
  );
  const catalog = await ctx.llm.listModels(provider);
  const model = await ctx.llm.resolveModelInfo(provider, "p01-mock");
  const prepared = await ctx.llm.prepareCall({ provider, model: "p01-mock" });
  const chunks = await Array.fromAsync(
    prepared.stream({ ...prepared.config, messages: [] }),
  );
  assert.equal(nativeGroup.models[0]?.id, "p01-mock");
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0].id, "p01-mock");
  assert.equal(chunks.at(-1)?.reason?.kind, "stop");
  await writeFile(
    new URL("../../../.agents/p01-live-host.json", import.meta.url),
    JSON.stringify(
      {
        probe: "P01 live Host",
        observedAt: new Date().toISOString(),
        node: process.version,
        catalog,
        model,
        chunks,
        nativeGroup,
        preservation: { ...snapshot, matchesBaseline: true },
        services: {
          llm: Boolean(ctx.llm),
          settings: Boolean(settings),
          credentials: Boolean(ctx.get("credentials")),
          subagents: Boolean(ctx.get("subagents")),
        },
      },
      null,
      2,
    ),
  );
}
