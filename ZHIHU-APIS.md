# 知乎开放能力接入

官方文档入口：<https://developer.zhihu.com/docs?key=zhihu_cli>。接口字段同时依据本机官方 Skill 的 `references/http-api.md` 核对。所有请求都由本项目服务端发送，使用 `.env` 的 `ZHIHU_ACCESS_SECRET`、Bearer 鉴权和秒级时间戳，不把凭据返回浏览器。以下入口仅限本机。

| 页面能力 | 官方接口 | 本机入口 |
| --- | --- | --- |
| 知乎搜索 | GET `/api/v1/content/zhihu_search` | POST `/api/zhihu/search`，kind=search |
| 全网搜索 | GET `/api/v1/content/global_search` | 同上，kind=global |
| 知乎热榜 | GET `/api/v1/content/hot_list` | GET `/api/zhihu/hot` |
| 主题问题推荐 | GET `/api/v1/user/question_recommendations` | POST `/api/zhihu/search`，kind=recommend，显式主题 |
| 问题回答摘要 | GET `/api/v1/content/question_answers` | 同上，kind=answers，questionUrl |
| 知识库目录 | GET `/api/v1/knowledge/bases` | GET `/api/zhihu/bases`，点击后读取 |
| 知识库 RAG | POST `/api/v1/knowledge/search` | POST `/api/zhihu/search`，kind=knowledge |
| 知乎直答 | POST `/v1/chat/completions` | POST `/api/zhihu/answer`，SSE |
| 当日额度 | GET `/api/v1/quota` | GET `/api/zhihu/quota`，点击后读取 |

“资料来源”选择知乎、全网、相关问题或知识库后搜索；结果可以带入原有刘看山聊天的 RAG 上下文。知乎热榜和指定问题回答也已从 CLI 改为直接 HTTP，不再依赖 CLI 执行。每次只取有界的一页，问题摘要没有自动翻页，不将摘要描述成全文。

知识库默认检索 public。用户主动加载目录并选择库时，ID 全程按字符串传输，所选库的检索片段不进入通用缓存或 FTS 索引；片段可随用户选择的聊天保存为该轮引用。`Content` 数组保留块顺序；缺少 OriginUrl 时只显示文档名，不伪造原文链接。没有自动上传文件，也不自动读取本人创作、关注或收藏。

统一聊天入口 `/api/chat` 自动提炼当前问题的公开主题，再调用知乎搜索；复杂知识问题或明确要求直答时，调用 `zhida-fast-1p5` 作为辅助综合，最后由 DeepSeek 结合允许引用的记忆自然回应。知乎不接收个人记忆和聊天历史。自动检索可关闭，右侧可手动选择资料。

回复下展开来源标题和“阅读原文”链接，保留官方 UTM 参数，并随聊天历史保存。没有公开链接时只显示文档名，不伪造链接。检索或直答失败时显示状态，已取到的来源仍可使用，不自动重试。原 `/api/zhihu/answer` 保留为兼容接口。

60 项离线测试覆盖自动路由、记忆过滤、来源链接和历史保存、检索失败、取消、各 API 参数及直答流式输出。
