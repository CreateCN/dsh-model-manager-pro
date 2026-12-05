# DSH Model Manager Pro

面向 DeepSeek Harness（DSH）的模型能力管理与虚拟模型抽象层。

项目计划统一模型身份识别、能力补全、推理变体归并与请求路由，让用户通过宿主原生推理档位选择实际模型服务。

## 当前状态

当前仅实现 [P01／#2](https://github.com/CreateCN/dsh-model-manager-pro/issues/2) 的 M0 技术验证：固定 DSH 0.2.2-rc.5，注册一个独立、零网络调用的 Mock 模型，并在真实 Host 原生模型目录验证可见。完整 MVP、三档路由、工具往返、设置恢复和 Go 客户端均留待后续工单。原创代码采用 MIT。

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
