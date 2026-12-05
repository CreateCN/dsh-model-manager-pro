# M0 以独立原生 Adapter 验证接入，不写原 Provider

P01 针对 [规格 #1](https://github.com/CreateCN/dsh-model-manager-pro/issues/1) 和 [工单 #2](https://github.com/CreateCN/dsh-model-manager-pro/issues/2)，使用 DSH 0.2.2-rc.5 的 `LlmAdapter`、`registerAdapter`、`listModels` 和 `resolveModel` 发布独立的 `dsh-model-manager-p01/p01-mock` fixture。选择原生服务边界而非全局 fetch 拦截或原 Provider 配置写回，使注册拥有 Cordis 生命周期清理、保持原目录与凭证引用；本票零网络固定文本流仅验证挂载，不提前绑定产品路由或持久化方案。

宿主 `session.selectModel` 会异步保存全局默认，故注册/启用过程与选择操作保持分离；本票不调用它。源码中的 `LlmRuntime.prepareCall` 是 P03 原 Provider 委托的候选公开边界，认证、嵌套 waterfall、replay 和工具事件仍需实际验证；P04 负责设置、可逆投影与完整版本恢复。采用独立 fixture 而非复用社区插件代码，避免在 M0 证据不足时引入版本耦合与复制义务。契约和证据见 [核对矩阵](../implementation/P01-CONTRACTS.md)及[运行记录](../implementation/P01.md)。
