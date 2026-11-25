# 刘看山 · 记忆与知识陪伴 Demo

独立的本机聊天 Demo：DeepSeek 负责陪伴与记忆整理，知乎开放平台提供问答、热榜与知识库检索，知乎直答提供辅助综合。回复附有可点击的原文来源。三维角色支持待机、点头、挥手与双耳轻摆。

## 运行

需要 Node.js 24 或更新版本。

```sh
npm ci
cp .env.example .env
npm start
```

Windows PowerShell 可用 `Copy-Item .env.example .env`。在 `.env` 填写 `DEEPSEEK_API_KEY` 和 `ZHIHU_ACCESS_SECRET`，或通过进程环境传入。服务只监听本机。

- 聊天与知识陪伴：<http://127.0.0.1:8793/>
- 骨骼动画预览：<http://127.0.0.1:8793/avatar-preview>，支持慢放、定格、显示骨骼、下载动画 GLB。
- 预设展示：运行 `npm run demo` 后打开 <http://127.0.0.1:8794/>。预设对话不调用模型；真实检索按钮需要同时运行主服务。

## 记忆与知识

重要记忆需要用户确认，支持拒绝、更正、遗忘和来源追溯。用户原话在生成前归档，停止生成后原话可能仍保留。记忆模块复用已有实现，数据在本项目独立保存。

自动检索将当前问题提炼为公开主题；知乎不接收个人记忆或完整聊天历史。复杂主题可参考直答，最终由看山结合允许引用的记忆回应。可以关闭自动检索，或在右侧手动选择资料。来源链接随聊天保存。

`data/` 下的 SQLite 数据库、缓存和 `.env` 均不纳入仓库。新克隆不包含个人聊天、已确认记忆或服务密钥。接口可能受授权、额度和限流影响，页面会显示相应状态。

## 角色与动画

当前模型 `public/models/kanshan-rigged.glb` 包含 15 根骨骼、独立左右耳骨和 idle / nod / wave 三个动画片段。进入聊天页挥手欢迎，收到消息及回复完成时点头，其余时间待机。支持暂停和系统减少动态设置。手臂原网格与身体连接紧，挥手采用保守幅度。

原始素材位于 `assets/source/kanshan-original.glb`，绑骨时保留网格、UV 和内嵌贴图。模型及刘看山 IP 请在素材授权范围内使用。本项目未接入官方数字人服务、语音或口型。

重新生成绑定模型需要 Python 3、NumPy、Pillow、SciPy：

```sh
python -m pip install numpy pillow scipy
npm run avatar:rig
```

`npm run avatar:build` 用于构建早期程序化模型，会覆盖模型清单；当前交付使用 `avatar:rig`。Lux3D 脚本为可选实验工具，使用 `LUX3D_CN_API_KEY` 或本机 `~/.lux3d/cn_api_key`。当前交付使用本地绑骨。

## 验证与结构

```sh
npm test
```

63 项离线测试覆盖记忆确认与过滤、来源引用、自动知识路由、API 参数、取消、骨骼蒙皮、独立双耳变形及动画状态。

- `server.mjs`：本机 HTTP / SSE 服务。
- `memory-*.mjs`、`relationship-memory.mjs`、`event-memory.mjs`：独立记忆模块。
- `unified-chat.mjs`、`zhihu-*.mjs`：知识检索、直答与引用。
- `public/`：聊天、三维角色与动画预览。
- `scripts/`：模型构建、绑骨与可选 Lux3D 工具。

详见 [架构](ARCHITECTURE.md) 和 [知乎接口说明](ZHIHU-APIS.md)。`WORKBENCH.md` 是历史研究记录，当前聊天不依赖工作台内部接口。
