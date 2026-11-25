# 刘看山当前架构

2026-11-25，当前使用 DeepSeek 官方 API 作为陪伴和记忆后端。此前的工作台内部接口研究保留为历史资料，不是当前生产链路。

```mermaid
flowchart LR
  UI[刘看山页面] --> CHAT[陪伴对话 /api/chat]
  CHAT --> MEMORY[移植的记忆模块]
  MEMORY --> DB[(独立 SQLite 记忆库)]
  CHAT --> DS[DeepSeek 官方 API]
  MEMORY --> DS
  CHAT --> RAG[选定的资料上下文]
  RAG --> Z[知乎搜索 / 热榜 / 回答 / 全网搜索]
  RAG --> KB[知乎知识库 RAG]
  CHAT --> PLAN[当前问题公开主题规划]
  PLAN --> RAG
  PLAN --> ZHIDA[知乎直答辅助综合]
  ZHIDA --> DS
```

## 三类调用

| 能力 | 提供方 | 授权来源 | 数据范围 |
| --- | --- | --- | --- |
| 陪伴对话、Memory Agent 提取、安全分类 | DeepSeek 官方 API，默认 deepseek-flash | 用户明确授权的现有 DEEPSEEK_API_KEY 环境变量，或本项目 .env | 当前输入、有限历史、允许引用的记忆及用户选定的 RAG 片段 |
| 热榜、搜索、问题摘要、主题推荐、知识库检索、额度 | 知乎数据开放平台 | 本项目服务端 ZHIHU_ACCESS_SECRET | 显式主题、链接、知识库范围或 ID；不自动发送个人记忆 |
| 知识辅助综合 | 知乎直答 | 同一知乎数据授权 | 当前公开主题；不发送个人记忆、聊天历史或知识库原文 |

统一入口 `/api/chat` 负责记忆召回、公开主题规划、知乎检索、可选直答和 DeepSeek 最终回答。引用只允许来自本轮检索结果，原始 UTM 链接和引用状态随回复保存。自动检索可关闭；纯记忆回忆、静静陪伴和安全处置不自动查资料。检索失败保留陪伴回答并显示服务状态。原 `/api/zhihu/answer` 仅保留兼容接口。

## 配置

```dotenv
LLM_PROVIDER=deepseek
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
DEEPSEEK_API_KEY=
ZHIHU_ACCESS_SECRET=
```

用户已明确授权使用本机现有 DEEPSEEK_API_KEY。它由服务进程继承，不复制到源码或浏览器；本项目 .env 中该字段保持空白。启动 Node 时环境变量优先于 .env。进程所在环境没有这把密钥时，需要自行配置本项目环境或 .env。不读取小棘项目的 .env，不复制其数据库。

记忆代码移植自小棘；数据仍在 `kanshan-companion/data`。重要偏好等待用户确认，拒绝、更正、遗忘、有效期、人物关系及事件引用策略继续生效；公开资料不会直接写成用户事实。

DeepSeek 与知乎凭据互相独立，不进行自动降级或替代。原始用户话语按原流程在生成前归档，回复停止后原话可能保留；原子事实提取由同一 DeepSeek API 异步执行。模型调用会使用相应服务的额度。

## 验证

63 项离线测试覆盖 DeepSeek 默认路由、凭据隔离、流式对话、Memory Agent 共用配置、记忆确认/召回/停用、人物与事件、RAG 上下文及来源、知乎 HTTP 接口和直答流式输出。另通过现有环境密钥完成一次真实 DeepSeek 短回复连通测试。没有把模拟测试结果描述为所有实际场景的准确率保证。

官方模型配置依据：<https://api-docs.deepseek.com/zh-cn/>。运行 `npm run model:check` 可发起一次最多 32 输出 Token 的真实连通检查。

角色渲染由本地 Three.js 模块完成，加载带双耳骨骼的 GLB；动画状态独立于对话后端，不触发模型或 Lux3D 调用。角色预览页提供动作进度与骨骼显示。
