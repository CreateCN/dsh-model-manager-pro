import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const PINNED_DSH_VERSION = "0.2.2-rc.5";

/** Load this installation's public entry, never a second fixture dependency. */
export async function loadNative(
  name: string,
  installation = process.env.DSH_INSTALL_DIR,
): Promise<any> {
  const installDir = installation;
  assert.ok(installDir, "DSH_INSTALL_DIR must name the pinned installation");
  assert.equal(
    process.versions.node.split(".")[0],
    "24",
    "Node 24 is required",
  );
  const manifest = JSON.parse(
    await readFile(join(installDir, "package.json"), "utf8"),
  ) as { name: string; version: string };
  assert.equal(manifest.name, "@deepseek-ai/dsh");
  assert.equal(manifest.version, PINNED_DSH_VERSION);
  const installed = createRequire(join(installDir, "package.json"));
  const info = installed(`${name}/package.json`) as { version: string };
  assert.equal(
    info.version,
    name === "@deepseek-ai/cordis" ? "4.1.0" : PINNED_DSH_VERSION,
  );
  return import(pathToFileURL(installed.resolve(name)).href);
}

/**
 * Installation-specific test seam. Only this temporary credential file is
 * writable; no profile, settings, controller, or default-model service mounts.
 * Dynamic Host types intentionally remain at this test-only import boundary.
 */
export interface P03Fixture {
  ctx: any;
  credentialRef: string;
  initialKey: string;
  originalConfig: {
    providers: {
      "p03-original": {
        displayName: string;
        api: string;
        baseURL: string;
        apiKeyEnv: string;
        compat: {
          thinkingFormat: string;
          supportsReasoningEffort: boolean;
          maxTokensField: string;
          supportsStore: boolean;
        };
        models: {
          id: string;
          input: string[];
          contextWindow: number;
          maxTokens: number;
          reasoningEfforts: { medium: string; high: string; xhigh: string };
        }[];
        retryPolicy: { mode: string; maxRetries: number };
      };
    };
  };
  sourcePlugin: any;
  rotateCredential(value: string): Promise<void>;
  cleanup(): Promise<void>;
}

/** Mount the real original provider against a caller-owned loopback Mock. */
export async function createP03Fixture(
  endpoint: string,
  installation?: string,
): Promise<P03Fixture> {
  const url = new URL(endpoint);
  assert.equal(url.protocol, "http:");
  assert.equal(url.hostname, "127.0.0.1");
  assert.ok(url.port, "Mock endpoint must use an explicit loopback port");
  assert.equal(url.username, "");
  assert.equal(url.password, "");
  assert.equal(url.pathname.replace(/\/$/, ""), "/v1");
  assert.equal(url.search, "");
  assert.equal(url.hash, "");

  const [{ Context }, llm, piAi, credentials, local, environment] =
    await Promise.all([
      loadNative("@deepseek-ai/cordis", installation),
      loadNative("@deepseek-ai/dsh-llm", installation),
      loadNative("@deepseek-ai/dsh-llm-pi-ai", installation),
      loadNative("@deepseek-ai/dsh-credentials", installation),
      loadNative("@deepseek-ai/dsh-credentials-local", installation),
      loadNative("@deepseek-ai/dsh-launch-environment", installation),
    ]);
  const ctx = new Context();
  // This workspace's /media filesystem reports 0755 for a requested 0600
  // file; use private OS temporary storage so the native permission check holds.
  const temporaryHome = await mkdtemp(join(tmpdir(), "dsh-p03-fixture-"));
  let cleaned = false;
  const cleanup = async (): Promise<void> => {
    if (cleaned) return;
    cleaned = true;
    try {
      await ctx.fiber.dispose();
    } finally {
      await rm(temporaryHome, { recursive: true, force: true });
    }
  };
  try {
    // Explicit empty native snapshot blocks process and both .env fallbacks.
    ctx.provide(
      environment.DSH_LAUNCH_ENVIRONMENT_KEY,
      environment.createLaunchEnvironmentSnapshot([]),
    );
    await ctx.plugin(llm.default);
    await ctx.plugin(local.LocalCredentialProvider, {
      path: join(temporaryHome, ".credentials.yaml"),
      dshHome: temporaryHome,
      watch: false,
    });
    const ref = credentials.credentialRef("P03_SYNTHETIC_API_KEY");
    const initialKey = `p03-synthetic-${randomUUID()}`;
    await ctx.credentials.set(ref, initialKey);
    const originalConfig: P03Fixture["originalConfig"] = {
      providers: {
        "p03-original": {
          displayName: "P03 original pi-ai Mock",
          api: "openai-completions",
          baseURL: endpoint.replace(/\/$/, ""),
          apiKeyEnv: ref,
          compat: {
            thinkingFormat: "openai",
            supportsReasoningEffort: true,
            maxTokensField: "max_tokens",
            supportsStore: false,
          },
          models: [
            {
              id: "p03-wire-model",
              input: ["text"],
              contextWindow: 8192,
              maxTokens: 256,
              reasoningEfforts: {
                medium: "medium",
                high: "high",
                xhigh: "xhigh",
              },
            },
          ],
          retryPolicy: { mode: "normal", maxRetries: 0 },
        },
      },
    };
    // The namespace carries Config + apply. Cordis materializes Volatile here.
    const sourcePlugin = ctx.plugin(piAi, structuredClone(originalConfig));
    await sourcePlugin;
    assert.equal(ctx.get("settings"), undefined);
    assert.equal(ctx.get("sessionController"), undefined);
    assert.equal(ctx.get("agentDefaultModel"), undefined);
    assert.equal(ctx.get("sessionPersistence"), undefined);
    return {
      ctx,
      credentialRef: ref,
      initialKey,
      originalConfig,
      sourcePlugin,
      rotateCredential: async (value: string): Promise<void> => {
        await ctx.credentials.set(ref, value);
      },
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
