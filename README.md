# DSH Model Manager Pro

面向 DeepSeek Harness（DSH）的模型能力管理与虚拟模型抽象层。

项目计划统一模型身份识别、能力补全、推理变体归并与请求路由，让用户通过宿主原生推理档位选择实际模型服务。

## 当前状态

[P01](docs/implementation/P01.md)、[P02](docs/implementation/P02.md)、[P03](docs/implementation/P03.md) 的技术验证已完成。[H01／#28](https://github.com/CreateCN/dsh-model-manager-pro/issues/28) 的 Host 模型目录覆盖层核心已在独立宿主源码 checkout 完成并通过验收；工单已关闭，详见 [H01 实施与验收记录](docs/implementation/H01.md)。完整 MVP 尚未完成，原生客户端接线 H02、持久发布与恢复 H03、P04 和 Go 实测等后续工作仍独立待验。原创代码采用 MIT。

**当前运行版尚未安装 H01。** 当前 DSH 安装、用户 profile 和现有 GUI 均未应用宿主补丁；本项目安装命令也不会自动部署该宿主扩展。H01 的本地实现通过验收，不等于官方已合并、已发布或当前客户端已具备可见目录功能。

- 宿主源码仓库：[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)。固定基线为 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`）。
- 本机隔离源码位置：`.agents/h01-host-source`；分支：`feat/h01-model-catalog-overlay`。该目录被 Git 忽略，不随本项目克隆分发；宿主实现仍为未提交改动。
- 验收候选：`h01-rc5-f07517eea28f0df8`。**1781 项相关测试、8 项构建和 2 项聚合检查通过**，另有真实进程、TypeScript 回放及 Python SDK 冒烟证据。
- [实施状态索引](docs/implementation/STATUS.md) · [变更日志](CHANGELOG.md) · [源码候选哈希清单](docs/evidence/H01-source-candidate.json)

## P01 快速验证

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build
npm test
npm run format:check
npm run test:host
```

要求 Node 24；测试使用真实 Cordis/LLM 公共服务，不读个人凭证或调用付费模型。上述命令不修改 DSH profile。实际挂载、目录证据、清理步骤和视觉验证限制见 [P01 实施记录](docs/implementation/P01.md)；[固定版本契约](docs/implementation/P01-CONTRACTS.md)区分运行通过与仅源码证据。

## 仓库内容

- [贡献指南](AGENTS.md)：仓库组织、开发约定与验证要求。
- `docs/agents/workspace.yaml`：共享的 Agent 工作区配置。

## 参与开发

开始前阅读 [AGENTS.md](AGENTS.md)，有权访问内部项目根文档的贡献者还应阅读该文档。提交变更时注明关联需求与验收编号、验证结果及风险。构建、运行与测试命令见上面的 P01 快速验证。
