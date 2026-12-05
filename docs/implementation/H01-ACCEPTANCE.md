# H01 acceptance evidence

Record exported for this project documentation update; verification results below were established during H01 implementation.

Status: H01 accepted in the isolated source checkout. Independent whole-objective closure audit reports no confirmed Standards or Spec blocker. This record does not imply upstream merge, installation into the live profile, or completion of H02/H03.

## Candidate identity

- Official source repository: https://github.com/deepseek-ai/deepseek-harness.git
- Fixed tag: `dsh-v0.2.2-rc.5`.
- Base/HEAD: `9c2670d3bce5275e0d1610272958121af87787bb`.
- Isolated branch: `feat/h01-model-catalog-overlay`.
- Candidate id: `h01-rc5-f07517eea28f0df8`.
- Candidate manifest digest: `f07517eea28f0df81cd5d459bc59282a70472d8dbb88ecb1bb86d1b57d5d2751`.
- Per-file hashes and byte sizes: [H01-source-candidate.json](../evidence/H01-source-candidate.json), covering 67 modified/new files. No commits or pushes were created.
- The running installation, Web GUI and user profile were not changed. The source candidate is not an official release and its upstream version remains the pinned baseline.

## H01 criteria

| Criterion from issue #28                                                                                     | Evidence                                                                                                                                                                                                                                                                                                                                                                                                     | Result                                                                              |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| No-overlay raw catalog, resolve and call behavior remains compatible; no automatic selection/default changes | Existing LLM service/topology suites; real process verifies original metadata and defaultMaxTokens before/after virtual calls; implementation does not call model selection/default setters                                                                                                                                                                                                                  | Passed for the covered Host API paths; H02 owns selector consumption                |
| Registration/hide/restore affects visible catalog only; atomic virtual+hidden observation                    | catalog-overlay.spec.ts publication/revision cases; catalog-process.e2e.ts raw and virtual real process receipt, with a failing hiddenOriginals-negative control                                                                                                                                                                                                                                             | Passed                                                                              |
| Native/virtual conflicts and stale/foreign tokens fail without partial state                                 | Public overlay conflict/token tests; source preflight reentrant-reservation regression; initial failed source-registration leaves raw/configuration directories unchanged                                                                                                                                                                                                                                    | Passed                                                                              |
| Multiple hiding owners and late old HMR actions remain isolated                                              | Real Loader/Include YAML test remounts overlay A under the same id, observes newer epoch, preserves B, rejects old token and verifies late old dispose/apply do not change the current catalog                                                                                                                                                                                                               | Passed                                                                              |
| In-flight calls bind generations; resources outlive route removal and new calls fail explicitly              | SourceLifetime tests; raw/prepared stream retention; source removal/replacement withdraws dependent virtual routes; process waits stream then asynchronous cleanup; production FileHandle credential/attachment/fs and root-teardown cases                                                                                                                                                                   | Passed for source-owned and declared dependency resources                           |
| Content/capability changes do not create mixed snapshots; ongoing changes are bounded                        | Explicit maxAttempts; generation-change read/refresh retry tests; fixed metadata vs dynamic availability; real native listing capability/badge updates; virtual image projection and pricing retain the source adapter. Independent closure probe observed exactly 3 attempts for maxAttempts=3 under continuous updates, then the bounded conflict error                                                    | Passed                                                                              |
| Reservation coordinates source update, owner unload and externally observed persistence outcomes             | Source updates wait behind claim; refresh needing publication fails promptly; same-context prepared/unknown root shutdown; recordPersistence/publicationStatus/deferCommitted tests distinguish reserved, unknown, durable, applied, aborted and deferred. Independent timeout-observation probe verified unknown blocks apply/abort without changing the catalog, followed by observed non-commit and abort | Passed for the in-process H01 protocol; H03 owns disk verification/restart recovery |
| Notification errors do not roll back commits or starve other observers; disposal is idempotent               | Synchronous/asynchronous observer failure tests; duplicate dispose tests; production topology recovery after a failed directory remount                                                                                                                                                                                                                                                                      | Passed                                                                              |
| Public interface/version/source/reproduction/limitations documented; independent reviews                     | Package/subsystem bilingual references, upgrade guide, candidate manifest, commands below; Standards findings fixed. Final independent closure audit read the specification and actual source, checked all candidate hashes, ran 69 targeted tests and reported Standards 0 / Spec 0 confirmed blockers                                                                                                      | Passed                                                                              |

## Latest executed verification

All commands ran from the isolated Host checkout. No live provider inference was called: tests use loopback/scripted fixtures or recorded replay.

```sh
node node_modules/vitest/vitest.mjs run \
  packages/llm/llm/tests packages/llm/llm-pi-ai/tests \
  packages/llm/llm-deepseek/tests packages/llm/llm-deepseek-api-key/tests \
  packages/llm/llm-deepseek-account/tests \
  packages/core/agent-loop/tests/loop.spec.ts \
  packages/session/session-title-llm/tests/llm.spec.ts \
  packages/experimental/translator/tests/deepseek.spec.ts --maxWorkers=2
```

Result: 76 files, 1781 tests passed. Receipt: `bash-81f0983617724557`. A later test-only ImageAttachmentLimits annotation and test formatting correction passed targeted lifetime tests; no behavior expectation was weakened.

```sh
pnpm run build:artifacts
pnpm run build:check
```

Result: artifacts 8/8 passed, 371 client artifacts recorded (`bash-a1b74299e08e453e`); subsequent Host/Client aggregate checks 2/2 passed (`bash-63e23a99b48a4d42`). A final recheck of the exact candidate also passed both programs (`bash-287fb34d12024fba`, 24.25 seconds).

```sh
pnpm exec vitest run --config vitest.e2e.config.ts \
  packages/llm/llm/tests/catalog-process.e2e.ts --retry 0
DSH_EXAMPLE_MODE=src pnpm exec vitest run --config vitest.e2e.config.ts \
  packages/llm/llm/tests/catalog-process.e2e.ts --retry 0
```

Result: built and source process tests passed; two independent built test processes also passed concurrently during fixture verification. On-disk receipt confirms actual import plane, raw/visible projection, stream delegation, unchanged original defaults, source withdrawal, retained stream completion and cleanup ordering. Latest built rerun is in `bash-d16b26025f1d49f0`.

```sh
DSH_EXAMPLE_MODE=src DSH_SNAPSHOT=replay \
DSH_SNAPSHOT_MAX_CONCURRENCY=1 DSH_SNAPSHOT_MAX_WORKERS=1 \
pnpm run test:snapshot snapshots/sdk/sdk.snapshot.ts \
  -t 'replays (text-turn|ptc-cancel) through dsh --profile sdk'
```

Result: 2 passed / 39 deliberately unselected. Existing canonical recordings were not modified. Covers TypeScript SDK normal result and cancellation with notification/persisted Session projections. Latest rerun: `bash-d16b26025f1d49f0`.

```sh
UV_PROJECT_ENVIRONMENT="$PWD/.agents/h01-python-acceptance-venv" \
uv sync --locked --project python/sdk --no-default-groups
PYTHONPATH="$PWD/python/sdk/src:$PWD/python/sdk-runtime/src" \
.agents/h01-python-acceptance-venv/bin/python \
python/sdk/tests/manual_sdk_agent_smoke.py --repo-root "$PWD"
```

Result: isolated local editable SDK/runtime, official Python source smoke exited 0, one loopback Messages request, expected response, compressed Session persisted, temporary DSH home removed. Latest rerun: `bash-ca3a239f33bd4d92`. No global packages or Python lockfiles changed. Single-executable distribution was not built or claimed.

Documentation checks: 610 primary type-equivalence blocks and 610 paired derivatives, exported JSDoc, 129 generated catalog artifacts/regions, 1258 bilingual pairs, upgrade-guide format, document budgets and Markdown wrapping passed. Scoped implementation/test lint and `git diff --check` passed.

## Review record and remaining limits

- Standards axis initially found virtual image capability forwarding and stale outcome documentation; both fixed. Final dependency-era Standards pass identified missing callback-lifetime upgrade guidance; added in both languages and explicitly closed by reviewer.
- Spec axis initially found reentrant publication mutation, source removal leaving virtual routes callable, and delayed catalog cancellation; public regression tests now cover the fixes.
- Final targeted dependency review verified generation cleanup, unknown claim teardown, native failed-remount recovery and two providers sharing a credential resource; no new confirmed issue.
- Whole-objective closure audit completed against the exact candidate: 67 per-file hashes/byte sizes matched; 69 additional targeted tests passed; continuous-change and external-timeout observations were independently exercised; no confirmed Standards or Spec blocker remains.
- Legacy third-party adapters remain usable through raw APIs, but global overlay reservation fails explicitly while unversioned sources are registered. Built-in API-key/account/pi-ai sources are migrated.
- An unknown external durable write keeps its claim held until the writer supplies evidence. Timeout is not proof of rollback. H03 must persist/reconcile operation records and implement crash recovery.
- Source-owned resources and declared service dependencies remain alive while retained. Arbitrary callback-private resources remain the contributor's responsibility; the upgrade guide explains admission-time listener capture.
- H02 still owns native selector adoption, and H03 owns durable product restore/history. This Host extension alone does not complete P04 or the MVP.
- Upstream currently does not accept external PRs, and repository access is read-only; deliverable is a local reviewed candidate and reproducible patch, not an upstream accepted release.

## Preservation

At final closure, SHA-256 comparisons for all 19 original pending parent files and byte comparisons for parent status, diff and index passed. Source work lives under the parent's ignored `.agents/` directory. Candidate archives are `tracked.patch` and `new-files.tar.gz`; no user changes are included in an automatic commit.

## Deployment status

H01 is complete only as an accepted local Host source candidate. The running DSH installation and user profile have not installed it. The local source checkout is `.agents/h01-host-source`, on `feat/h01-model-catalog-overlay`; it is ignored and is not included in this documentation commit. The candidate manifest identifies files, but does not distribute a source patch. Issue [#28](https://github.com/CreateCN/dsh-model-manager-pro/issues/28) is closed. H02, H03 and P04 retain their own implementation and acceptance work.
