# P03 验证记录

对应 #4、FR-06/08 首版子集、M0.3、Q3/6/11/14。仅为 M0 最小 PoC。

## 环境与命令

DSH、LLM、Agent、Session、credentials、llm-pi-ai wrapper：0.2.2-rc.5；Cordis 4.1.0；实际 pi-ai 1.7.0；Node24.18.1、npm12.0.2、TypeScript5.9.3、Prettier3.6.2。

- `npm run typecheck`、`npm run build`：通过。
- `npm test`：原有29项通过，不依赖本机额外DSH安装。
- `npm run test:p03`：17项真实Provider/凭证/HTTP边界测试通过，需要固定DSH安装。
- `npm run test:p03:native`：三档文本+high完整工具往返，5次实际HTTP、1次工具execute、usage/finish/事件通过。
- `npm run format:check`、`git diff --check`、`npm run test:host`：最终验收时复跑。

## 红绿与运行发现

1. 初始delegator缺失，参数型测试红；真实pi-ai+credentials-local和固定三档预绑定后绿。
2. 仅透传流没有本虚拟route replay envelope，工具/replay测试红；加入带版本/目标的封装、克隆历史后绿。
3. 对原生adapter在block-end后取消，仍可能得到stop；虚拟每次转发前检查signal后绿。
4. 用80ms定时取消曾在首次SDK加载时早于HTTP，因此不是可靠“阻塞读取”测试；改为Mock收到首请求后触发取消，另保留超时兜底。
5. `/media`权限语义使0600请求文件显示0755；真实credentials-local拒绝继续。改用私有/tmp临时目录，保持原生权限校验和finally删除。
6. live Host没有shell的DSH_INSTALL_DIR；以显式记录的安装锚文件传入，并核对包名/版本。Adapter registration是可调用disposer不是.dispose；修正后真实Host启用成功并最终移除inspector。

## 证据

- [真实Host](P03-live-host.json)：原生目录三档、实际参数请求、认证布尔、挂载前中后脱敏设置投影/目录/默认哈希一致；不是原始凭证逐字节核验。
- [真实原生Agent](P03-native-selection.json)：每个case的选择/请求/流/工具事件，只有合成输入，未记录Authorization/key。
- 原Provider使用官方插件而非替身；仅服务器Mock。只在隔离Context临时写入合成凭证，用户的原Provider与凭证未读取/写入。
- 双层waterfall、固定controls与replay降级限制见 [ADR-0004](../adr/0004-p03-bounded-native-delegation.md)。浏览器页面点选、Go、12组合、完整事务等不在本票已通过结论中。

## 独立审查与干净快照

- Standards：初审0明确违规、1低优先级重复搭建建议；两个案例改用已有setup后，复核0明确违规、0未解决异味。
- Spec：最终0验收阻断，独立复跑17项测试及真实Agent脚本；额外在原生最终Adapter边界验证合法replay恢复、错误version/target剥离。原Provider卸载后的prepared文本仍完成，但历史replay按当前注册表降级，已在实施文档明确列为M0限制。
- 从提交e7449b3创建干净快照，独立npm ci --ignore-scripts（workspace cache）、typecheck、build、29默认测试、17项P03、format、test:host、P03 native全部通过。
- pack dry-run包含30文件，排除私有docx、.agents、测试源码、node_modules，并包含ADR-0004。仅产物检查，未发布。

原13个未提交规划文件按启动备份逐字节核验，status/diff/index一致；PR23保持OPEN及原head/updatedAt。
