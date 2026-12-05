# P02 验证记录

关联 [#3](https://github.com/CreateCN/dsh-model-manager-pro/issues/3)，FR-05/06、M0.2、Q1/3/6/11。仅为 M0 PoC，不代表 P06 或完整产品完成。

## 环境和运行

- 实测：2026-12-05，Linux，Node 24.18.1、npm 12.0.2、TypeScript 5.9.3、Prettier 3.6.2。
- Host/LLM/Agent/Session：DSH 0.2.2-rc.5；Cordis 4.1.0。原生脚本逐包验证版本，解析路径记录在其 JSON。
- `npm run typecheck`、`npm run build`：通过。
- `npm test`：29 项通过（原有 14 项＋P02 15 项）。
- `npm run format:check`、`git diff --check`：通过。
- `npm run test:host`：原 P01 正常文本、正常 stop、清理通过。
- `node --experimental-strip-types scripts/p02-native-selection.ts`：三档原生选择、实际请求、流式返回和会话清理通过；[原生证据](P02-native-selection.json)。
- 真实 Web Host 一次性 inspector：官方管理器安装/移除均 `application: applied`、无 warnings；内部 Adapter/HTTP server 自动清理；[运行与清理证据](P02-live-host.json)。

## 测试先行记录

1. 原生目录元数据测试最初因 P02 模块缺失失败；最小 Adapter 后通过。
2. medium wire/stream 测试初始返回 `UNSUPPORTED_OPTION`，构建真实 Chat Completions/分段 SSE 后通过。
3. 取消回归发现一次读取已缓存的多条 SSE 会在 aborted 后继续输出 stop；每条事件消费前检查 signal 后通过。审查期间再补 block-start/block-end 边界红测，修复同一事件多次 yield 之间的取消检查，两条边界回归转绿。
4. 真实 Agent 传递空 `toolHistory`，初始被当作工具支持请求报错；新增空历史 red test，改为只拦截非空工具/更新后通过。
5. 高/xhigh/缺省、未知 effort/model、HTTP 503、截断、非法 JSON、length、非空工具及生命周期共同验证正常/非正常退出分离。

## 原生证据的分层

- live profile：实际 `sessionController.modelCatalog()` 含 `p02-virtual` 及三档；三次 prepared calls 经真实 HTTP；原 Provider **脱敏配置投影**、原目录、默认选择哈希在挂载前中后相同。未读写实际凭证值。
- 隔离完整原生 Agent：`agent.model.select` 产生真实 `model/selection`；真实 Agent loop 记录 request/header、发 HTTP、接收 stream、提交 assistant/message。不是模拟 Agent，不是只调用 Adapter。
- 未调用 live `session.selectModel`，因为固定版本该入口会保存全局默认。隔离 Context 无默认保存、持久化和 controller 服务，故没有改变用户会话或默认。
- 浏览器 doctor 经正确权限重试后返回 0 browsers connected。页面点击/截图未完成，不将 Host 目录作为视觉验收。Go 实测归 P05。

## 审查与完整性

- Standards 独立审查：明确规范违规 0；低优先级测试搭建去重建议 1，作为后续维护，不共享生产路由期望值。
- Spec 初审发现取消 yield 边界 P2，修复于 `e38f3d0`；独立复核 15 项 P02、全量 29 项及原生脚本通过，最终阻断 0。
- 从 `git archive e38f3d0` 创建干净快照，使用工作区内 npm cache 完成 `npm ci --ignore-scripts`、typecheck、build、29 项测试、format、P01 Host 和 P02 native 全部通过。`npm pack --dry-run --json` 检查 23 个文件，不含私有 docx、`.agents`、tests、scripts 或 node_modules；不执行发布。
- 默认 npm cache 位于只读用户目录，第一次 clean install/pack 返回 EROFS；改用快照内 `.npm-cache` 后完成。不把环境失败当作成功测试。
- 最终重建后重新运行原生脚本及真实 Host probe，三档全过；官方管理器再次移除 inspector，`application: applied`。日志中的现有 peer/deprecation 警告不作为新功能结果。

开始实施前原有 13 个修改/未跟踪文件已逐字节备份；最终哈希保持相同，不纳入 P02 提交。PR #23 的 state/head/updatedAt 均保持原样。
