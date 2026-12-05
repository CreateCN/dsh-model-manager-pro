# 变更日志

本日志区分项目文档、技术验证与实际部署状态；仅记录已确认结果，不将工单关闭视为运行环境自动升级。

## 未发布

### 文档 — 2026-12-05

- 记录 [H01／#28](https://github.com/CreateCN/dsh-model-manager-pro/issues/28) 已完成 Host 目录覆盖层核心的隔离源码实施与验收，工单已关闭。
- 补充 [H01 实施记录](docs/implementation/H01.md)、[验收矩阵](docs/implementation/H01-ACCEPTANCE.md)、[源码候选哈希清单](docs/evidence/H01-source-candidate.json)及[实施状态索引](docs/implementation/STATUS.md)。
- 更新 README，说明 P01–P03 技术验证已完成、H01 的本机源码位置与后续 H02／H03／P04 边界。
- 固定宿主基线为 `dsh-v0.2.2-rc.5`／`9c2670d`；H01 验收候选为 `h01-rc5-f07517eea28f0df8`，相关回归为 76 文件／1781 测试，构建 8／8、构建后检查 2／2，通过真实进程与双 SDK 验证。
- **部署状态不变：当前运行版尚未安装 H01。** 宿主实现仍在 `.agents/h01-host-source` 的 `feat/h01-model-catalog-overlay` 本地分支中，尚未提交或推送；本次仅提交项目状态文档和证据清单，不发布宿主包，不更改用户 profile。
