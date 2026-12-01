# 看山统一本地参考音色

天气播报、专注结束和开启自动讲解后的聊天回复使用同一个 CosyVoice 零样本参考音色。喝水提醒保留用户原录音。没有配置本地模型时，文字功能仍可使用；语音失败不会退回系统播报音色。

## 当前实现

- 模型：官方 `iic/CosyVoice-300M` 基础模型，支持参考音频；不是只能使用固定说话人的 SFT 版本。
- 推理代码：CosyVoice `074ca6dc9e80a2f424f1f74b48bdd7d3fea531cc`，代码与依赖安装在本项目 `vendor/`。
- 本机验证：Windows、Python 3.12、PyTorch 2.6 CUDA 12.4、RTX 4060 Laptop 8GB。
- 参考录音及其转写放在 `vendor/voice-reference/`，仅在本机提取和缓存音色特征。
- 音频通过 localhost 返回浏览器。合成文本及 WAV 缓存只留在当前服务内存，最多 16 条；不会调用云端 TTS。
- 模型与依赖下载安装需要网络；首次加载的文本规范化模块也可能检查官方资源缓存。参考声音与待合成文本不上传。

## 安装

需要 Git、Python 3.12 和支持 CUDA 的 NVIDIA 显卡。先准备自己的、或已获授权的清晰 MP3/WAV 及对应逐字转写。

```powershell
python scripts/setup-reference-voice.py --reference "C:/audio/reference.mp3" --transcript "这里填写录音里的准确原话。"
```

安装程序创建独立虚拟环境，下载官方模型并验证 SHA-256，将本机路径写入被忽略的 `.env`。脚本不修改小棘的运行环境或读取小棘用户数据。已有 CUDA 2.6.0 官方 wheel 时可用 `--cuda-wheel-dir` 复用本机安装包。公开依赖版本见 `scripts/voice-runtime-lock.txt`。

个人录音、音色特征、模型权重和生成的试听音频均被 Git 忽略；仓库源码不包含这些文件。新机器需要运行安装程序并提供自己的参考录音。喝水原录音仍需放置在 `assets/audio/water-reminder.mp3`。

## 使用与验证

```powershell
npm run voice:verify
npm start
```

`voice:verify` 生成专注、天气和聊天三句合成样本，保存到 `vendor/voice-reference/previews/`，并检查输出 WAV 头。该命令会单独加载模型，正常使用服务期间无需反复运行，以免同时占用显存。

在“陪伴小工具”点击“试听看山统一音色”，可使用当前参考音色合成新的专注提醒。点击“停止语音”可以停止；开启自动讲解后，聊天回复、天气和专注结束提醒会走统一播放入口。长句按最多 140 字分段，引用编号、网址及常见 Markdown 标记会先移除。

状态接口：`GET /api/voice/status`。短句合成接口：`POST /api/voice/synthesize`，JSON `{ "text": "想说的话" }`，限制 180 字，成功返回 `audio/wav`，只供本机单用户 Demo 使用。

当前参考样本仅约 2.85 秒，采用零样本推理而非训练新模型。不同句子的语气与相似度可能变化；试听确认后可用更长的清晰录音改善。自动转写可帮助检查内容，但不能证明音色相似度或每个读音准确。

本机三句初次合成耗时约 2.8–4.4 秒；速度受硬件和句长影响。浏览器可能要求先点击试听以允许播放；失败会显示提示并保留文字。`npm test` 中的语音测试使用模拟播放与接口，不读取私人录音或启动 GPU 模型。
