# 战舰机动助手 · FleetManeuver

《战舰世界》PC 版的非官方离线机动图。输入舰名，选潜艇来向和距离，比较有无损管的操作时点。可直接在浏览器打开，也可编译成 Windows 单文件程序。

## 下载 2.0.0

| 版本 | 使用方法 |
| --- | --- |
| [Windows x64 一键安装包](https://github.com/zbwdashygo/wows-fleet-maneuver/releases/download/v2.0.0/FleetManeuver-Setup-2.0.0.exe) | 双击安装到当前用户目录，无需管理员权限。缺少桌面运行环境时，快捷方式会打开离线网页版。 |
| [免安装包（含离线网页）](https://github.com/zbwdashygo/wows-fleet-maneuver/releases/download/v2.0.0/FleetManeuver-Portable-2.0.0.zip) | 解压后打开 `app.html` 即可使用。Windows x64 也可运行 `FleetManeuver.exe`。 |

Windows 程序未签名。可下载 [SHA-256 校验清单](https://github.com/zbwdashygo/wows-fleet-maneuver/releases/download/v2.0.0/SHA256SUMS.txt) 核对文件，也可查看[版本说明和历史版本](https://github.com/zbwdashygo/wows-fleet-maneuver/releases)。

**第一次使用**，按 Ctrl + 1 输入 `mdn`，选「蒙大拿」，切换损管状态看建议何时起舵。曲线越低，模拟中平均命中的鱼雷越少。建议受来向、距离和模型假设影响，实战结果可能不同。

![机动速查](docs/lookup.png)

## 2.0 机动速查

打开后点左上角舰名，或者按 Ctrl + 1 搜索自己的战列舰。只选战舰即可读取默认曲线。按损管状态切换结果，点击曲线或拖动滑块查看每秒的均值。点「逐秒表格」可以导出 CSV，点「分潜艇看」可以检查同一套动作在哪些对局里表现更差。

| 查询方式 | 模拟范围 |
| --- | --- |
| 只选战舰 | 双标、前管两批，27 条潜艇记录，4、6、9 km 和 40°、90°、140°。排除射程外的组合，共 228 个组合、684 组样本 |
| 已知距离和方位 | 选定标记、距离、方位和波次，每条符合条件的潜艇记录取 15 组样本 |
| 指定潜艇 | 单艇 143 组样本。甩尾后波要求固定后管，两种转向使样本数翻倍 |

起点为标记命中、全速中舵。每条线先粗选一套固定的车钟、舵量与损管指令，再仅改变起舵时间，逐秒计算 0 至 24 秒。车钟备选为全速、立即半速或立即停车。用损管的候选时点为 0、6、12、18、24 秒。各样本等权。可用损管时也可以保留。结果只表示这些候选方案中的最低均值。

时间窗取最低点相邻、均值增加不超过 0.25 枚且优于全速直航的连续秒点。若只有一个秒点或超过四分之一的组合变差，界面提示不稳定。分潜艇表沿用同一个操作，不为每艘潜艇另选时机。「高级分析」会独立优化单一场景，包含更多档位、损管时机和回放，结果可能不同。

![高级分析](docs/app.png)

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

可选安装包需要 NSIS 3.11。在项目根目录运行 `makensis.exe /INPUTCHARSET UTF8 windows\setup.nsi`，得到当前用户安装包。缺少 WebView2 或 .NET Framework 4.8 时，快捷方式会打开离线网页。

## 高级分析与快捷键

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

时间曲线保存在 `data/sweeps.json`。修改模拟、面板或扫描逻辑后，先执行 `node build.cjs`，再执行 `node tools/sweep.cjs` 更新曲线。205 组不同机动参数覆盖 303 条舰艇记录。引擎或输入变化时旧曲线自动失效。没有有效预计算时会在本机按需推演。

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
