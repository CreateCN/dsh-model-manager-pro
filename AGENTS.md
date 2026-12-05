# Repository Guidelines

## Project Structure & Module Organization

This repository is in technical planning; application code and tooling have not been scaffolded.

- `DSH Model Manager｜项目根文档与开发计划.docx` is a private, gitignored requirements and acceptance baseline. Authorized contributors should consult their local copy before implementation; proposed interfaces and licensing require verification.
- `docs/agents/workspace.yaml` contains shared agent workspace configuration with generated comments.
- Planned source modules: `src/identity`, `catalog`, `capabilities`, `virtual-models`, `adapters`, `probe`, `host`, `ui`, and `storage`.
- Planned supporting directories: `tests/{unit,integration,e2e,fixtures}`, `docs/adr`, and `docs/compliance`. These do not exist yet. No asset directory is established.

Keep core models and algorithms independent of DSH; isolate host integration in `src/host` and protocol translation in `src/adapters`.

## Build, Test, and Development Commands

No dependency manifest, lockfile, build scripts, development server, or test runner exists yet. Establish reproducible commands when scaffolding and update this guide with their exact usage.

Current inspection commands:

- `git status --short`: inspect working-tree changes.
- `git diff --check`: check tracked changes for whitespace errors; review newly added files separately.

## Coding Style & Naming Conventions

No language, formatter, or linter is configured. Match existing file formatting; use two-space indentation for YAML and descriptive module names following the planned directories. Configure language-specific formatting and linting during scaffolding.

Use the plan's domain terminology consistently: `ModelIdentity`, `ProviderModel`, `CapabilityEvidence`, `EffectiveCapability`, and `VirtualModel`. Verify candidate host APIs against pinned DSH/SDK source before coding; record decisions in `docs/adr`.

## Testing Guidelines

No testing framework, filename convention, or numeric coverage threshold is established. Select and document these with the initial test setup.

Follow acceptance cases T01–T06: unit tests for identity, capability merging, and routing; mock HTTP integration tests for request construction and streaming/tool calls; host end-to-end tests for effort selection and recovery. Default tests must avoid paid external calls. Record environment versions, reproducible commands, and expected versus actual results.

## Commit & Pull Request Guidelines

The repository has no commits, so no historical convention exists. Use concise imperative subjects, for example `Add mock gateway routing fixtures`.

PRs should identify relevant FR/T requirements, summarize behavior and risks, and include validation evidence. Attach screenshots for UI changes and ADR links for architectural decisions.

## Security & Configuration

Preserve explicit user settings, expose unknown/conflicting capabilities, and fail explicitly for unsupported effort mappings. Require authorization for paid probes; redact credentials and prompts from logs. Before reusing third-party code, verify its pinned license and record provenance.
