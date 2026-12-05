# Repository Guidelines

## Project Structure & Module Organization

P01 provides a minimal DSH 0.2.2-rc.5 Mock adapter verification fixture, not the product MVP. Read `docs/implementation/P01.md` when reproducing the Host mount or checking M0 evidence.

- `DSH Model Manager｜项目根文档与开发计划.docx` is a private, gitignored requirements and acceptance baseline. Authorized contributors should consult their local copy before implementation; proposed interfaces and licensing require verification.
- `docs/agents/workspace.yaml` contains shared agent workspace configuration with generated comments.
- Planned source modules: `src/identity`, `catalog`, `capabilities`, `virtual-models`, `adapters`, `probe`, `host`, `ui`, and `storage`.
- Current implementation: `src/host`; native Host integration tests in `tests/integration`, optional live probe in `tests/fixtures/live-inspector`, reproducible probe in `scripts`.
- Evidence and source/license records: `docs/implementation`, `docs/evidence`, `docs/adr`, and `docs/compliance`. Other planned modules remain unimplemented.

Keep core models and algorithms independent of DSH; isolate host integration in `src/host` and protocol translation in `src/adapters`.

## Build, Test, and Development Commands

Use Node 24 and the committed npm lockfile. Run `npm ci --ignore-scripts`, `npm run typecheck`, `npm run build`, `npm test`, and `npm run format:check`. Run one test with `node --experimental-strip-types --test tests/integration/mock-host.test.ts`; `npm run test:host` exercises the native LLM service in an isolated context. These commands do not install into the user's profile. Live installation and cleanup steps are in `docs/implementation/P01.md`.

Current inspection commands:

- `git status --short`: inspect working-tree changes.
- `git diff --check`: check tracked changes for whitespace errors; review newly added files separately.

## Coding Style & Naming Conventions

Use strict TypeScript with NodeNext ESM and explicit type imports. Prettier formats source, tests, scripts, JSON and YAML (two-space indentation); `tsc --noEmit` checks types. Keep module names descriptive. Dependency declaration checking is skipped for the SDK's optional Host-only type imports; project code remains strict.

Use the plan's domain terminology consistently: `ModelIdentity`, `ProviderModel`, `CapabilityEvidence`, `EffectiveCapability`, and `VirtualModel`. Verify candidate host APIs against pinned DSH/SDK source before coding; record decisions in `docs/adr`.

## Testing Guidelines

Use the Node built-in test runner and `*.test.ts` names. P01 tests exercise the real Cordis and LlmRuntime public boundaries; no numeric coverage threshold is set. Core product and Mock HTTP seams remain for subsequent tickets. Keep test expectations independent of implementation constants.

Follow acceptance cases T01–T06: unit tests for identity, capability merging, and routing; mock HTTP integration tests for request construction and streaming/tool calls; host end-to-end tests for effort selection and recovery. Default tests must avoid paid external calls. Record environment versions, reproducible commands, and expected versus actual results.

## Commit & Pull Request Guidelines

Use concise imperative subjects with an issue reference, for example `Add P01 native Mock adapter verification (#2)`. Stage only the current ticket's changes; preserve pre-existing planning edits.

PRs should identify relevant FR/T requirements, summarize behavior and risks, and include validation evidence. Attach screenshots for UI changes and ADR links for architectural decisions.

## Security & Configuration

Preserve explicit user settings, expose unknown/conflicting capabilities, and fail explicitly for unsupported effort mappings. Require authorization for paid probes; redact credentials and prompts from logs. Before reusing third-party code, verify its pinned license and record provenance.
