# CloudBase 部署与安全清单

本项目按业务边界拆分云函数。小程序端只负责选择媒体、上传到当前用户目录以及调用云函数，不直接读写数据库。

## 1. 部署云函数

在微信开发者工具中分别选择 `cloudfunctions/pet-profile`、`avatar-generation`、`behavior-analysis`、`island-agent`、`story-service`，执行“上传并部署：云端安装依赖”。确认云端安装的是 `wx-server-sdk@4.x`，运行时建议使用 Node.js 20。生图、行为识别、Agent 和故事函数内存至少 512 MB、超时时间设为 180 秒；档案函数使用 256 MB、30 秒即可。

当前 npm 公共仓库中的最新版 `wx-server-sdk@4.0.2` 会固定安装带已知审计告警的 `@cloudbase/node-sdk`、`axios` 和 `lodash.set/unset`。`npm audit fix --force` 会把微信 SDK 降到 2.x，导致本项目的 CloudBase AI 接口不可用，因此不要执行强制修复。发布前应复查腾讯是否发布了新版 4.x SDK；在官方修复前，保持所有外部输入白名单、固定数据库字段路径，且不要把任意用户 URL 或请求配置透传给 SDK。

超时不能依赖 `cloud.init` 参数；需要在 CloudBase 控制台的云函数配置中设置。普通事件云函数支持 1–900 秒，数字分身生图和下载链路需要高于默认的 3 秒。

也可以复制 `cloudbaserc.example.json` 为本机部署配置，填入环境 ID 后用 CloudBase CLI 部署。不要提交真实环境 ID 或凭据。

## 2. 开通 AI 模型

云函数使用以下 CloudBase AI 模型：

- 图片行为识别：`glm-5v-turbo`
- 视频行为识别：`qwen3.5-plus`
- 今日故事整理：`hy3`
- 数字分身生图：`HY-Image-v3.0-I2I-ToB-v1.0.1`（`hunyuan-image`）

如果某个模型在当前地域不可用，应在控制台选择同能力模型并同步修改对应业务函数。行为识别失败时允许主人明确选择行为；数字分身失败时档案会保留，可在“我的”页重试。

## 3. 数据库权限

首次部署前，请在云开发控制台一次性创建这些集合；业务请求和定时任务不会在运行期建表：

`pets`、`syncs`、`stories`、`friends`、`agent_events`、`analyses`、`ai_usage`

每个集合都切换到自定义安全规则，并设置：

```json
{
  "read": false,
  "write": false
}
```

这会拒绝所有客户端直接读写；云函数服务端 SDK 与控制台管理操作不受该客户端规则影响。不要改成“所有用户可读”，公开宠物也必须经过云函数的字段白名单，才能保证原始照片不外泄。

建议建立复合索引：

- `pets`: `_openid + createdAt(desc)`、`publicProfile`
- `syncs`: `_openid + createdAt(desc)`
- `agent_events`: `_openid + createdAt(desc)`
- `friends`: `_openid + intimacy(desc)`
- `pets`: `lastAgentAt(asc)`

可以为 `analyses.expiresAt`、`ai_usage.expiresAt` 配置过期清理，减少历史临时数据。

## 4. 云存储权限

云存储切换到自定义安全规则：

```json
{
  "read": "auth != null && (resource.openid == auth.openid || resource.openid == auth.uid)",
  "write": "auth != null && (resource.openid == auth.openid || resource.openid == auth.uid)"
}
```

所有上传路径由云函数签发，格式为 `users/{openid}/pets/...` 或 `users/{openid}/syncs/...`。页面展示前会通过 `getTempFileURL` 换取短期地址；业务数据仍保留原始 fileID 用于所有权验证。

公开社交只返回 AI 数字分身 fileID，绝不回退到原始宠物照片。关闭“岛上社交公开”后，宠物不会进入其他用户的岛屿列表或自主社交候选。

## 5. 云函数调用权限

在 CloudBase 云函数“权限控制”中设置：

```json
{
  "*": {
    "invoke": false
  },
  "pet-profile": {
    "invoke": "auth != null && auth.loginType != 'ANONYMOUS'"
  }
}
```

定时触发器不受客户端调用规则影响。云函数内部仍会使用 `OPENID` 对宠物、媒体、分析记录和同步事件做所有权校验。

## 6. 定时 Agent

`cloudfunctions/island-agent/config.json` 已配置 `cyberpet-agent-tick`，每 6 小时运行一次。部署后在云函数触发器列表确认它存在，并检查日志中的 `scanned`、`processed`。

同一宠物、区域、6 小时时段使用稳定事件 ID；重复触发不会重复增加亲密度或岛屿记忆。页面进入场景只读取公开宠物和今日事件，不会制造关系。

## 7. 上线前验收

1. 新账号创建宠物，默认社交关闭，其他账号看不到名称或头像。
2. 开启社交后，其他账号只看到 AI 数字分身；原始照片的临时地址不可跨账号获取。
3. 同一同步请求断网重试，技能和记忆只增加一次。
4. 直接编译锁定区域或构造分享路径，云函数返回 `AREA_LOCKED`。
5. 连续进入同一场景，亲密度不变化；等待定时 Agent 事件后只增长一次。
6. 跨过上海时区零点后，“今日动态”和“今天的故事”不显示昨日记录。
7. 云函数日志中不输出媒体临时 URL、OPENID 或完整用户输入。

官方参考：

- https://docs.cloudbase.net/database/security-rules
- https://docs.cloudbase.net/storage/security-rules
- https://docs.cloudbase.net/cloud-function/security-rules
- https://docs.cloudbase.net/cloud-function/function-configuration/config
- https://docs.cloudbase.net/cli-v1/functions/configs
