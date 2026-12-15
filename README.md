# 战舰机动助手 · FleetManeuver

《战舰世界》PC 版的非官方离线机动图。输入舰名，选潜艇来向和距离，比较有无损管的操作时点。可直接在浏览器打开，也可编译成 Windows 单文件程序。

![机动助手主界面](docs/app.png)

## 本地运行

准备 Node.js 20 或更新版本。项目使用 Node 内置模块，无需安装 npm 依赖。

```sh
git clone https://github.com/zbwdashygo/wows-fleet-maneuver.git
cd wows-fleet-maneuver
node build.cjs
```

打开 `dist/app.html`。首次构建从浩舰读取 WG 453 版面板及舰名，缓存到 `.cache/`。程序运行时无需联网。详细数据源和离线构建方法见[来源说明](SOURCES.md)。

### 构建 Windows 版

在 Windows x64 上，安装 .NET Framework 4.8、Edge WebView2 Runtime，完成以上步骤后在项目根目录执行以下命令。

```powershell
powershell.exe -NoProfile -File .\windows\build.ps1
```

输出为 `dist/FleetManeuver.exe`。首次编译会下载指定版本的 WebView2 SDK 并校验 SHA-256。生成的程序不带数字签名，启动时在当前用户的 `%LOCALAPPDATA%\FleetManeuver` 下展开资源。收藏与最近查询保存在本机。

## 使用

| 操作 | 用途 |
| --- | --- |
| Ctrl + K 或 / | 全库检索，支持中文、英文、编号、拼音、首字母及国别等级 |
| Ctrl + 1 / Ctrl + 2 | 只查战列舰 / 只查潜艇 |
| ↑ ↓、Enter、Esc | 在检索框中选择、确认、取消 |
| ← →、↑ ↓ | 在主界面调整方位、距离 |
| Ctrl + D | 收藏或取消收藏整组场景 |
| 单击操作卡、空格 | 跳到下令时点、播放或暂停回放 |

可以试试 `mdn`、`shi li fen`、`4501` 或 `德系 10级`。同名舰艇按编号区分。当前检索范围有 303 条战列舰记录（含 27 条额外模式或测试记录）和 27 条潜艇记录。

## 读图和限制

- 舰艏为 0°，每格 10°。圈色用于快速预览，点击后以该方位的精算为准。
- 时间从标记命中算起。回放展示六档车钟、五档舵令和带惯性的模拟航速。亮色档位为指令，黄线与黄点表示模拟响应。
- 在固定的全速中舵初始状态下，对比 143 组条件。甩尾后波是附加假设，两种转向共 286 组。舰体长宽使用三倍缩放，未校准客户端轨迹、地形、交叉火力或实际伤害。
- 这是独立的游戏模拟工具。平均值只用于比较所测方案，不代表实战命中概率。程序不读取、控制或注入游戏进程。

## 开发与测试

```sh
npm test
```

测试覆盖检索、方位数据、预计算结果一致性和回放。模型或面板参数变化后，构建会自动停用旧结果。也可用 `node build.cjs --no-presets` 手动停用。若要重算整套结果，先运行 `node build.cjs`，再执行 `node tools/recalculate.cjs`，最后运行 `npm test`。重算会覆盖 `data/results.json`、`data/rings.json` 和版本校验文件 `data/presets.json`，可能需要数分钟。

| 目录 | 内容 |
| --- | --- |
| [src](src) | 页面、检索、回放与 Web Worker 计算逻辑 |
| [data](data) | 编号、检索词、模拟预计算和回放场景索引 |
| [tools](tools) | 游戏面板读取及预计算脚本 |
| [windows](windows) | C# 桌面壳、原创图标、Windows 构建脚本 |
| [test](test) | 可独立运行的测试 |

## 许可

原创程序代码采用 [MIT License](LICENSE)。游戏名称、第三方资料和依赖不随本项目重新授权。详见[数据与第三方说明](SOURCES.md)。本项目与游戏发行方及数据站没有官方关联。
