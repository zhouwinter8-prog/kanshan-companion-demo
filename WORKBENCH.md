# 看山工作台模型接口适配

> 历史研究记录：当前项目已改用 DeepSeek 官方 API。请以 ARCHITECTURE.md 为准，本文件不作为当前配置指南。

2026-11-25：现有刘看山页面保留，聊天、Memory Agent 提取与安全分类统一使用 `model-config.mjs` 选定的工作台模型服务。知乎热榜、搜索和回答摘要仍走官方 zhihu-cli；它们使用数据开放平台独立授权。两类凭据不会互相替代。

## 接口依据与验证边界

官方创作支持页 <https://kstation-token.event.zhihu.com/> 提供工作台客户端下载和额度领取；本次没有找到面向第三方应用的公开模型 API Key 申请文档。

以下接口从本机已安装的官方看山工作台客户端代码核对得到，属于客户端实际使用的接口，不等于官方承诺稳定的第三方 SDK：

- Base URL：`https://xiaohuanxiong.com/api/web/llm/v2`
- 模型目录：`GET /api/web/llm/v2/zhihu_model_catalog`
- 聊天：`POST /api/web/llm/v2/chat/completions`
- 鉴权：`Authorization: Bearer <工作台授权令牌>`，企业身份可附 `X-Org-Code`。
- 请求：Chat Completions 结构，`messages`、`model`、`stream: true`；接收 SSE `choices[].delta.content`。

核对来源为 `D:/junction黑客松/raccoon-zhihu/resources/app.asar` 中的 `build/electron/main/client/models/hostedModels.js`、`build/electron/main/agent/llmSettings.js` 和 `build/shared/client/enterprise.js`。选定代码的只读副本位于本项目 `vendor/kstation/app-inspect/`，不作为源码发布。

本机工作台的模型绑定记录包含 `zh-hackathon-model-1`、`zh-hackathon-model-2`，模板先选择前者。它们尚未通过本项目的真实授权模型目录验证；请以实际账号目录为准，不假定任何账号都能调用。

未携带凭据访问实际模型目录返回 HTTP 401。本项目没有读取工作台登录凭据、Cookie、加密账户存储，也没有把用户之前提供的知乎数据 Access Secret 发往该模型接口。当前处于**接口适配完成、真实账号授权待完成**状态。

## 配置与验收

在本项目 `.env` 设置：

```dotenv
LLM_PROVIDER=kstation
KSTATION_BASE_URL=https://xiaohuanxiong.com/api/web/llm/v2
KSTATION_ACCESS_TOKEN=
KSTATION_MODEL=zh-hackathon-model-1
KSTATION_ORG_CODE=
```

`KSTATION_ACCESS_TOKEN` 必须是工作台对外授权使用的有效凭据，不是知乎数据 Access Secret。获取方式及外部应用使用范围应由工作台提供方确认。不要将令牌写入前端、源代码或日志；不要自行提取桌面应用的登录会话。工作台登录令牌可能过期，当前适配未实现工作台登录或自动续期。

配置后运行 `npm run workbench:check` 检查真实账号模型目录与选定模型，再运行 `npm start`。目录读取不发送聊天或个人记忆。聊天、提取和安全分类会将所需文本交给工作台模型服务，按账号额度计费；本项目不自动重试付费生成请求。

所有 UI 保留个人记忆确认、拒绝、遗忘及知乎来源控制；数据库仍是本项目独立目录。缺少授权时，热榜和公开问答检索可单独使用，模型回复及自动记忆提取等待工作台授权。

`npm test` 当前 44 项通过，使用临时数据库和模拟工作台服务，覆盖模型目录、Bearer/组织头、SSE、记忆提取、RAG 和来源持久化。此结果不代表真实账号模型调用已成功。

自有兼容服务仅在显式设置 `LLM_PROVIDER=openai-compatible` 时使用 `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`；选择工作台时忽略这些旧配置，避免误用原服务密钥。
