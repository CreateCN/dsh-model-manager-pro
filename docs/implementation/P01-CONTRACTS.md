# P01 固定版本契约核对

对应 [#2/P01](https://github.com/CreateCN/dsh-model-manager-pro/issues/2)、FR-05/06/07、M0.1、Q1/2/6/14/17。基线为本机安装包 `@deepseek-ai/dsh@0.2.2-rc.5`，不是上下文中名字类似 checkout 的 dev-context 插件容器。没有 Cordis Inspect 工具可调用，当前实际挂载由官方插件管理器和一次性 Host probe 验证。

## 版本与来源

| 项目 | 实际核对版本 | 用途 |
| --- | --- | --- |
| DSH CLI/Host | 0.2.2-rc.5 | 当前 web profile，原有 URL `http://127.0.0.1:3992` |
| `@deepseek-ai/dsh-llm` | 0.2.2-rc.5 | 真实运行的公开 LLM 契约，同时精确锁入测试依赖 |
| `@deepseek-ai/cordis` | 4.1.0 | 插件激活、注入与 effect 清理 |
| SDK app/minimal 包 | 0.2.2-rc.5 | 安装锚可解析；仅 manifest/源码核对，未启动 SDK profile |
| 已安装 `@deepseek-ai/dsh-llm-pi-ai` | 0.2.2-rc.5 | P03 委托候选；本票不依赖或复制 |
| 其实际 pi-ai | 1.7.0 | 从 adapter 的安装目录解析，区别 manifest 范围 `^1.3.0` |
| Node / npm / TypeScript / Prettier | 24.18.1 / 12.0.2 / 5.9.3 / 3.6.2 | 本项目验证工具；profile 包管理器为 pnpm 11.21.0 |

本项目全部传递开发依赖由 [lockfile](../../package-lock.json)固定完整性与 resolved URL。Host 其余依赖是当前安装证据，不代表整个 DSH 传递依赖闭包已由本项目锁定或完成发布审计。可通过安装锚定位每个被核对包：

```sh
"$DSH_NODE_EXECUTABLE" -e 'console.log(require.resolve(process.argv[1]+"/package.json",{paths:[process.env.DSH_INSTALL_DIR]}))' @deepseek-ai/dsh-llm
```

## 契约矩阵

下表的源码定位均指上表固定版本发布包的 `src`，通过安装锚解析，而非猜测 API 名称。

| 契约 | 公开入口与源码定位 | 本次实际验证 | 后续运行归口/限制 |
| --- | --- | --- | --- |
| Adapter | `@deepseek-ai/dsh-llm/src/index.ts:217–317,408–490`：`LlmAdapter`、`ctx.llm.registerAdapter`；重复 route 原子失败，effect disposer；每个模型 HTTP 请求须带 `attributionHeaders()` | 真正 web profile 插件 `active`，独立 Mock route 挂载、准备调用、文本流；隔离测试验证释放不损坏已有 Provider | 本票没有 HTTP 请求，故没有 wire/attribution 通过结论；P02/P03 验证 |
| 原生模型目录 | 同包 `src/index.ts:726–780`：`listProviders/listModels/resolveModelInfo`；`@deepseek-ai/dsh-api-session-controller/src/catalog.ts:20–72`、`src/index.ts:339–345`：`sessionController.modelCatalog()` | 真正原生 selector 数据源返回本项目的 provider group 与 `p01-mock`；不只是手写目录或本地替身 | 浏览器扩展未连接，页面渲染、点选与截图未验证；目录成功不代表客户端调用链全部成功 |
| effort | `@deepseek-ai/dsh-llm/src/types.ts:413–431`、`src/index.ts:926–960`：ordered opaque ids、可选 `defaultEffort`，无效值报 `UNSUPPORTED_REASONING_EFFORT` | exact Mock metadata 成功，明确无 reasoning 声明 | 三档、默认档与请求编码仍是源码证据，P02/P03 运行验证；没有证据时不添加 off |
| Web 设置 | `@deepseek-ai/dsh-client-ui-settings/src/client/contract/slots.ts:46–85`：`settings.section`/`.icon`/`settings.plugins.tab`；client `configForms`；`@deepseek-ai/dsh-api-settings-controller/src/index.ts:91–157` | 官方管理器显示设置相关插件 active；Host probe 确认 `settings` 服务存在 | UI slot、section、交互与错误反馈仅源码证据，P04 运行；P01 不实现管理界面 |
| 持久化 | `@deepseek-ai/dsh-settings/src/index.ts:298–423`：describe/update/replace/mutate + expectedRevision；`@deepseek-ai/dsh-config-editor/src/index.ts:34,87–152`：profile patch、文件锁、atomic write、reconcile 回滚 | 只读 Provider 设置投影哈希在 fixture 禁用/启用前后一致；本票无业务状态写入 | 仅证明底层候选机制存在，未验证 20 次历史、完整版本原子发布/重启恢复；P04，生产实现 P08/P13/P17 |
| 认证/凭证引用 | `@deepseek-ai/dsh-credentials/src/index.ts:171–256`：resolve/describe/reference；`@deepseek-ai/dsh-llm-pi-ai/src/config.ts:355–359`：`apiKeyEnv` 为 credential-ref；authorization flow 与 OAuth/ambient auth 不等同于 API key | 真实 Host 有 `credentials` 服务；代码与 probe 均不读取/写入凭证值，也无任何凭证解析请求 | 原 Provider 认证引用、工具往返中的认证语义仅源码证据，P03 运行；不把 configured 状态当成功授权 |
| 原 Provider 委托 | `@deepseek-ai/dsh-llm/src/index.ts:183–215,305–308,975–1053,1185–1198`：`prepareCall` 捕获 config/metadata/adapter generation，`.stream()` 走 waterfall | 本项目自己的 prepared call 实测成功 | 对已有 Provider 的再次委托尚未运行；P03 必验认证、冻结输入的新对象映射、嵌套 waterfall、replay、工具/usage/cancel，不凭本票通过推定 |

额外的子 Agent 契约（不是上表“原 Provider 委托”的替代）：`@deepseek-ai/dsh-subagent/src/types.ts:28–65`、`src/index.ts:252–291,515–555` 公开 activation/provider 注册；`src/child-agent.ts:88–118` 说明模型继承及换 route 清 effort。当前研究子任务只证明一次普通委托，不证明虚拟模型或 Go 链路。

## 防止错误复用的发现

- `listModels`、`resolveModelInfo` 是 Host 服务方法；`dsh-llm` 生成的 Remote 只包含 discoverModels/listConfigurableProviders/listProviders。Web 总目录用 `session.modelCatalog`，不虚构 `llm/listModels` Remote。
- `@deepseek-ai/dsh-api-session-controller/src/commands.ts:166–184` 的 `session.selectModel` 在选择后调用 `agentDefaultModel.saveSelection`。本票与后续启用过程都须与该写默认行为分离；用户主动点选的宿主行为另行评估。
- 自定义 Adapter 的 effort 是 opaque ID；内置 pi-ai schema 自有约束，标签 off 不自动构成上游确实关闭推理的证据。
- 单模型原生目录、Mock prepared stream、源码接口分别留证。P02–P06 仍未通过，M1/M2 继续受 M0 闸门约束。
