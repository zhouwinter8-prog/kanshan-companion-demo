# 在另一个 Node.js 项目中接入知乎 CLI

这份教程按本项目当前的接入方式整理，适用于后端由 Node.js 启动、需要通过知乎 CLI 搜索知乎或全网内容的项目。CLI 负责凭证与知乎 API 调用；你的应用仍需负责服务端调用、结果整理、前端展示和错误处理。

## 接入结构

```text
浏览器 / 其他客户端
        │
        ▼
你的应用后端 ── 启动 zhihu-cli 子进程 ── 知乎开放平台
        │                                  │
        └── 将搜索结果映射成项目数据       └── Access Secret 由 CLI 管理
```

**不要从前端调用 CLI 或向浏览器发送 Access Secret。** CLI 应由后端调用。Access Secret 由 CLI 的系统密钥链或部署环境的 Secret Store 提供。

## 1. 准备 Access Secret

1. 打开[知乎开放平台个人中心](https://developer.zhihu.com/profile)，使用知乎账号登录。
2. 申请一个 Access Secret，并按组织要求保管。不要提交到代码仓库、前端配置或日志。
3. 确认账号有目标 API 的权限和可用额度。全网搜索会消耗开放平台额度；额度以个人中心的「用量统计」和 `zhihu-cli quota` 为准。

## 2. 安装并认证 CLI

CLI 由知乎 Skill 提供安装脚本。Windows PowerShell 示例（本机 Skill 已安装时）：

```powershell
$ZhihuSkill = Join-Path $env:USERPROFILE ".codex\skills\zhihu"
powershell -ExecutionPolicy Bypass -File "$ZhihuSkill\scripts\run.ps1" status
powershell -ExecutionPolicy Bypass -File "$ZhihuSkill\scripts\setup.ps1"
```

读取 setup 输出的 `binary_path`，它是 CLI 可执行文件的绝对路径。之后将它配置给你的后端；不要假设服务进程的 `PATH` 中一定有 `zhihu-cli`。

在可以交互地访问系统密钥链的开发机上，按当前 CLI 支持的 `auth set --secret-stdin` 方式配置凭证。不要把 Secret 放在命令行参数里：

```powershell
& "<binary_path>" auth set --secret-stdin
```

在 CLI 提示输入时通过标准输入提供 Secret。完成后可用普通状态命令查看配置状态；`auth status --verify` 会进行在线验证并产生一次 API 请求。

**服务端、CI 和容器部署：** CLI 不会读取项目 `.env` 文件。由部署平台的 Secret Store 将 `ZHIHU_ACCESS_SECRET` 注入后端进程环境，并配置 CLI 绝对路径。不要把生产 Secret 写入仓库中的 `.env` 示例、镜像或日志。运行后端的系统账号必须能读取被注入的环境变量；仅在开发者桌面密钥链中配置的凭证不会自动共享给另一台机器或服务账号。

## 3. 安装 CLI 的机器配置后端

在后端自己的环境文件中添加配置。路径必须是 CLI 的实际绝对路径：

```dotenv
SEARCH_PROVIDERS=zhihu_cli,rss
ONLINE_SEARCH_CLI_PATH=C:\Users\<user>\AppData\Local\...\zhihu-cli.exe
```

本项目后端也兼容 `ZHIHU_CLI_PATH` 作为路径变量名。`SEARCH_PROVIDERS` 按顺序使用来源：

- `zhihu_cli,rss`：先查知乎 CLI，失败时由本项目的来源编排逻辑回退到 RSS。
- `rss`：只使用 RSS，不调用知乎 CLI，也不消耗知乎搜索额度。
- `zhihu_cli`：只使用 CLI；CLI 失败时没有 RSS 来源可兜底。

环境变量应在**启动后端进程之前**配置。修改后重启服务。注意环境文件要加入 `.gitignore`；`.env.example` 只写变量名或空值。

Linux/macOS 环境同样在后端配置中使用绝对可执行文件路径，例如：

```dotenv
ONLINE_SEARCH_CLI_PATH=/absolute/path/to/zhihu-cli
SEARCH_PROVIDERS=zhihu_cli,rss
```

容器里需要能访问该 CLI 二进制，并能在容器运行时获得 `ZHIHU_ACCESS_SECRET`。不要填写宿主机路径后假设它在容器内也存在。

## 4. 先在终端验证 CLI

用后端将使用的同一运行账号执行：

```text
<binary_path> auth status
<binary_path> search global --query "人工智能" --count 5 --search-db realtime
```

成功时第二条命令输出 JSON。若使用知乎社区搜索，可查看当前 CLI 的参数帮助后运行：

```text
<binary_path> search zhihu --help
```

不同 CLI 版本的搜索参数可能变化；以当前版本的 `--help` 为准。

## 5. 从 Node.js 后端调用

用 `execFile` 传入可执行路径和参数数组，避免将用户搜索词拼接进 shell 命令。调用只应发生在服务端：

```js
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const cliPath = process.env.ONLINE_SEARCH_CLI_PATH;
if (!cliPath) throw new Error("ONLINE_SEARCH_CLI_PATH 未配置");

export async function searchZhihu(query, count = 5) {
  const { stdout } = await execFileAsync(
    cliPath,
    ["search", "global", "--query", query, "--count", String(count), "--search-db", "realtime"],
    {
      encoding: "utf8",
      timeout: 25_000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true
    }
  );

  const payload = JSON.parse(stdout);
  if (payload.Code !== undefined && Number(payload.Code) !== 0) {
    throw new Error(payload.Message || "知乎 CLI 搜索失败");
  }

  const data = payload.Data ?? payload.data ?? payload;
  const items = data.Items ?? data.items ?? data.results;
  if (!Array.isArray(items)) throw new Error("知乎 CLI 返回中没有结果数组");

  return items.map((item) => ({
    title: item.Title ?? item.title ?? "未命名来源",
    url: item.Url ?? item.URL ?? item.url ?? item.link ?? "",
    excerpt: item.ContentText ?? item.contentText ?? item.summary ?? item.description ?? "",
    author: item.AuthorName ?? item.authorName ?? item.siteName ?? "",
    publishedAt: item.CreateTime ?? item.createTime ?? item.PublishedAt ?? item.publishedAt ?? null
  }));
}
```

根据具体产品的数据模型补充 `id`、来源类型和时间标准化。保留原始链接；展示时把标题和摘要作为来源材料，不要把搜索摘要误称为完整原文。

本项目参考实现位置：

- CLI 子进程调用、超时、JSON 解析与字段映射：`backend/src/providers/search/onlineSearchCli.provider.ts`
- 多来源合并和 RSS 回退：`backend/src/providers/search/searchSources.ts`
- CLI 路径和 `SEARCH_PROVIDERS` 配置：`backend/src/config/env.ts`
- 环境变量模板：`backend/.env.example`

## 6. 验证你的应用

1. 重启后端进程，确认它拿到 CLI 路径和凭证。
2. 调用应用自己的搜索接口。
3. 检查响应里是否有标题、摘要、作者、来源链接和时间等已映射字段。
4. 暂时将 `SEARCH_PROVIDERS` 设为 `zhihu_cli,rss`，确认 CLI 暂不可用时项目会按设计回退；不要用真实高频循环测试。
5. 查看知乎个人中心用量，确认调用数符合预期。

## 常见问题

| 现象 | 优先检查 |
|---|---|
| 后端提示 CLI 未配置 | 配置 `ONLINE_SEARCH_CLI_PATH` 绝对路径，并确认启动进程读取到了新环境变量 |
| 终端能运行，服务端报找不到文件 | 服务进程的用户、工作目录、PATH 和权限与交互终端不同；使用真实绝对路径 |
| 返回 `AUTH_REQUIRED` | 确认服务账号可访问凭证；服务器/容器通过 Secret Store 注入 `ZHIHU_ACCESS_SECRET` |
| CLI 返回 JSON 但没有结果 | 以当前 CLI 的 `--help` 检查搜索命令与参数，检查账号授权和关键词 |
| CLI 超时或非零退出 | 记录脱敏后的错误码和短错误信息；不要记录完整环境变量或 Secret |
| CLI 失败后应用无结果 | 检查是否启用了 `rss` 回退源；仅启用 `zhihu_cli` 时没有其他来源兜底 |

## 凭证与额度注意事项

- Access Secret 是开放平台凭证，不要暴露给浏览器、前端 bundle、Git、截图、日志或错误响应。
- 桌面开发使用系统密钥链；CI、容器和服务器使用部署平台的 Secret Store 注入 `ZHIHU_ACCESS_SECRET`。CLI 本身不读取项目 `.env`。
- 不要在日志中输出完整子进程环境、命令凭证参数或 Access Secret。
- 搜索与其他开放平台业务调用会消耗相应额度；避免定时无界轮询、失败后紧密重试和真实额度下的压力测试。
- 使用知乎内容时保留来源链接和作者信息，并按开放平台与知乎的适用规则展示。

## 官方入口

- [知乎开放平台个人中心与用量统计](https://developer.zhihu.com/profile)
- [知乎开放平台文档](https://developer.zhihu.com/docs)
- CLI 命令参考：安装 `zhihu` Skill 后查看 `references/cli.md`
