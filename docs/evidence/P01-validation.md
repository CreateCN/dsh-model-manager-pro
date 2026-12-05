# P01 验证摘要

执行日期：2026-12-05，Asia/Shanghai。工作区为独立项目仓库；Host 是原有 web profile，DSH 0.2.2-rc.5，Node 24.18.1。此摘要只记录 P01，未执行真实网关/付费调用。

| 命令/操作 | 预期 | 实际 |
| --- | --- | --- |
| `npm --cache .agents/npm-cache ci --ignore-scripts` | 从完整性锁文件安装，跳过安装脚本 | 成功，16 包；自定义 cache 仅适应当前 workspace-write 沙箱 |
| `npm run typecheck` | strict 项目代码无错误 | exit 0 |
| `npm run build` | 生成可加载 Host JS/d.ts | exit 0 |
| 各 `*.test.ts` 单文件 | 每个 TDD tracer 先红后绿 | 目录/解析/流式/工具错误/取消/controls 逐项留过失败后通过；生命周期初次即通过 |
| `npm test` | 7 个公共边界行为通过 | pass 7，fail 0，skip 0 |
| `git archive HEAD` 的干净快照中重跑 install/typecheck/build/test/test:host/format:check | 不依赖用户未提交规划或本机遗留应用文件 | 全部 exit 0，7 tests；快照只含提交 `0033aa3` 的文件 |
| `npm run format:check` | source/tests/scripts/JSON/YAML 格式一致 | All matched files use Prettier code style |
| `npm run test:host` | 真实 Cordis/LLM service、目录、prepared stream 与清理 | exit 0；一个模型，4 chunks，原 Provider list 恢复 |
| `npm pack --dry-run --json` | 白名单不含私有文档、node_modules 或本地状态 | 原创 JS/d.ts、patch、许可和指定文档；无 bundled dependencies；不是发布 |
| 官方 manager 安装项目与 inspector | `application: applied` 且 entry active | 已观察 include:dsh-model-manager-p01 active，无 warnings |
| 原生 `sessionController.modelCatalog()` | Mock group 精确可见 | [live Host JSON](P01-live-host.json)：group 与模型 ID 正确，正常文本 finish |
| 禁用/启用前后 | 旧 Provider 及默认值不变 | 脱敏设置、原目录、默认选择三份 SHA-256 一致；未读写凭证值 |
| 官方 manager 移除两个 fixture | 无遗留项目 route | [cleanup JSON](P01-cleanup.json)：mockAbsent=true、matchesBaseline=true；两个 remove 均 applied，无 warnings |

## 明确未覆盖

- BrowserSkill CLI 已就绪，但 doctor 报告 0 browsers connected。未生成页面截图，未验证原生选择器的浏览器渲染或点击。真实原生目录数据证据与视觉证据保持分离。
- 本票只有零网络文本 fixture，没有 Chat Completions HTTP wire、真实 Provider 委托、tool round trip、三档 effort、持久化/重启及 DSH Go 验收；分别由后续票承担。
- 原始凭证内容没有读取，因此不把脱敏设置哈希声称为凭证文件逐字节校验；保持凭证的依据是零凭证 API 访问和无相关写路径。
- 本地已有规划文档改动未收入本票提交；PR 规格来源是 GitHub #1/#2。P01 源码核对不放行 P06 闸门。
