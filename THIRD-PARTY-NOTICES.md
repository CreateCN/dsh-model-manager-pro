# Third-party notices

The P01, P02 and P03 adapters, tests and scripts are original MIT code by CreateCN. No community model-manager implementation, models.dev dataset, logo, or pi-ai implementation is copied into this package.

Runtime interfaces are supplied by the Host as peer dependencies:

- `@deepseek-ai/dsh-llm` 0.2.2-rc.5 — MIT, DeepSeek, https://github.com/deepseek-ai/deepseek-harness/tree/main/packages/llm/llm
- `@deepseek-ai/cordis` 4.1.0 — MIT, https://github.com/deepseek-ai/cordis

Their implementations are installed for integration testing, not bundled into the plugin artifact. Each dependency's distributed LICENSE remains authoritative. The lockfile records exact resolved versions and integrity; see `docs/compliance/P01-LICENSE-AUDIT.md` for scope and remaining release gates.
