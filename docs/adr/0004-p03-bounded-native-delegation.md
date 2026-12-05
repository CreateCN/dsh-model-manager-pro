# P03 用受限预绑定委托验证原 Provider，而非重写其协议与认证

P03 的 VirtualModel 通过 DSH 0.2.2-rc.5 公开 `LlmRuntime.prepareCall` 委托给原生 pi-ai Provider；真实协议编码、凭证解析和工具事件由原 Provider 完成，不修改原配置、不复制认证实现。`LlmAdapter.prepareCall(provider, model, signal)` 不接收请求 controls，而内层 prepared call 又要求配置精确相等，因此此 M0 fixture 在准备时绑定 medium/high/xhigh 三个固定配置（maxTokens=256），派发时选其中一个；拒绝其他 controls，避免派发时重新读取不同 generation 的配置，且明确三档准备并非一次跨档原子快照。

嵌套 Runtime 会执行两次 `llm/stream` waterfall，并按 Adapter 实例归属剥离历史 replay；保留这两层而不改全局 hook，通过带版本及上游 route 的私有 replay 封装仅恢复本虚拟入口生成的历史，再交内层 Runtime 复核。原 Provider 的既有历史 replay 在外层仍可能降级为标准内容；这不是任意 Provider/replay 兼容承诺。P03 固定无自动重试，动态 controls、全量历史、配置事务及 middleware 副作用仍由后续实现/闸门评估；不得将此限定 PoC 直接宣称生产方案完整。
