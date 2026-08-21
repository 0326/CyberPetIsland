# Cloud Function Split Refactor Design

**Goal:** 将原 `analyze-behavior` 单体云函数拆成按业务职责独立部署的 Event Functions，隔离生图超时和各领域发布风险。

**Architecture:** 保留现有 `pets`、`syncs`、`stories`、`friends`、`agent_events`、`analyses`、`ai_usage` 集合和数据结构。小程序继续只通过 `services/cloud.js` 调用云函数，由服务层按 action 映射函数名；每个函数目录自包含运行时代码，可在 CloudBase 中单独部署。

**Runtime:** WeChat Mini Program + CloudBase Event Functions + Node.js 20 + `wx-server-sdk@4.x`。

## Function boundaries

| Function | Responsibilities | Timeout |
| --- | --- | ---: |
| `pet-profile` | setup、媒体路径签发、媒体删除、创建/读取/修改宠物档案 | 30s |
| `avatar-generation` | 基于宠物照片生成并保存数字分身 | 180s |
| `behavior-analysis` | 图片/视频行为识别并保存 analysis | 180s |
| `island-agent` | 同步提交、技能成长、场景进入、好友、岛屿概览、定时 Agent | 180s |
| `story-service` | 当日事件查询、故事缓存和故事生成 | 180s |

## Data flow

1. 小程序启动调用 `pet-profile.setup`，由服务端幂等创建所需集合。
2. 创建流程调用 `pet-profile.createPet` 写入档案；成功后单独调用 `avatar-generation.generateAvatar`。
3. 数字分身失败只返回可重试错误，不回滚 `pets` 档案；“我的”页继续使用同一个 `petId` 重试。
4. 现实媒体识别先调用 `behavior-analysis.analyze`，主人确认后调用 `island-agent.commitSync`，进度更新仍由服务端事务完成。
5. 定时触发器只挂在 `island-agent`，故事生成只挂在 `story-service`。

## Migration and rollback

- 前端服务层先完成函数名映射，再部署新函数；数据库无需迁移。
- 旧 `analyze-behavior` 已从 `cloudbaserc.example.json` 和源码中移除，避免误部署单体入口。
- 若某个新函数部署失败，只影响对应业务；其他函数和已有 `pets` 数据不受影响。

## Verification

- 所有新函数通过 `node --check`。
- 静态契约验证部署函数清单、action 映射、身份校验、事务、AI 模型和定时触发器。
- 运行 `node --test tests/*.test.js` 验证现有领域、服务和页面契约。
