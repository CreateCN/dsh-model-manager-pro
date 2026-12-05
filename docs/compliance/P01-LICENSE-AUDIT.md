# P01 来源与许可核对

范围：[#2/P01](https://github.com/CreateCN/dsh-model-manager-pro/issues/2) 的原创实现、固定版本公共接口与当前验证产物。此记录不是 P19 的正式发布准入。

## 来源

- 原创实现：[Host adapter](../../src/host/index.ts)、测试、probe、配置均由本项目新写，许可 [MIT](../../LICENSE)，版权 CreateCN。未移植社区模型插件、models.dev 数据、pi-ai 源码或商标。
- 宿主接口来源：`@deepseek-ai/dsh-llm@0.2.2-rc.5`，包元数据 repository `https://github.com/deepseek-ai/deepseek-harness.git`，directory `packages/llm/llm`；LICENSE 全文已读，版权 `2026 DeepSeek`，MIT。
- Cordis：`@deepseek-ai/cordis@4.1.0`，LICENSE 全文已读，版权 `2021-present Shigma`，MIT。仅调用其公开接口，未复制实现。
- DSH 设置、认证、SDK app/minimal、session-controller、subagent 及 llm-pi-ai 0.2.2-rc.5 的 manifest 为 MIT，逐项源码定位见[契约矩阵](../implementation/P01-CONTRACTS.md)。本票不打包这些宿主实现。
- 安装中的 pi-ai 实际为 1.7.0，manifest MIT；其包根 LICENSE 本轮未找到，故仅作为候选接口来源，不引入、不复制、不宣称其全文分发核验通过。后续确需复用须补齐固定版本全文证据。

## 本项目精确锁定开发依赖

[lockfile](../../package-lock.json) 固定 16 个包及完整性，安装使用 `--ignore-scripts`。

| 包 | 版本 | manifest 许可 |
| --- | --- | --- |
| @deepseek-ai/cordis | 4.1.0 | MIT |
| @deepseek-ai/cosmokit | 1.9.0 | MIT |
| @deepseek-ai/dsh-llm、dsh-brand、dsh-error、dsh-timeout、dsh-typert-protocol、dsh-util-crypto、dsh-util-values | 各 0.2.2-rc.5 | MIT |
| @deepseek-ai/schemastery | 3.19.0 | MIT |
| @standard-schema/spec | 1.1.0 | MIT |
| zod | 4.6.6 | MIT |
| @types/node | 24.10.1 | MIT |
| undici-types | 7.16.0 | MIT |
| prettier | 3.6.2 | MIT |
| typescript | 5.9.3 | Apache-2.0 |

这些依赖用于构建/类型检查/测试；运行接口以精确 peerDependency 向宿主取得。没有 bundle 代码内联，也没有 vendored node_modules。TypeScript Apache-2.0 属开发工具而非插件随包运行实现；未来若重新打包依赖，重新审计并随附其完整声明。

## 产物检查及边界

以 `npm pack --dry-run --json` 检查 P01 package 的文件白名单：仅原创生成 JS/d.ts、patch、README、LICENSE、THIRD-PARTY-NOTICES 和本记录，排除私有 docx、`.agents`、用户规划、开发 node_modules、测试 probe。本次没有软件发布。

[THIRD-PARTY-NOTICES](../../THIRD-PARTY-NOTICES.md) 列出接口来源。后续 P19 仍需对正式发布包、Host 的完整传递依赖、实际复制代码及升级/安装产物重新做许可证与声明核对；本票没有放宽该闸门。
