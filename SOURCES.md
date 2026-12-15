# 数据与第三方说明

### 游戏面板与检索

- [浩舰数据库](https://iwarship.net/wowsdb/index) 的 [WG 453 版面板](https://iwarship.net/wowsdb/data/get-ship-detail/453)（0.15.11.0）和 [WG 舰名](https://iwarship.net/wowsdb/data/ship-name/wg) 由开发者首次构建时直接从来源站读取。仓库不包含两份原始响应、客户端文件、模型、贴图或官方界面资源。使用第三方数据时请遵守来源站条款。
- 如已有上述两个公开端点的 JSON，可在本地将其分别放到 `.cache/panel-453.json`、`.cache/names-wg.json` 后离线运行 `node build.cjs`。如面板参数与预计算版本不匹配，程序停用预计算，按所选条件重新计算。外部服务可能变更或下线。
- [WoWS ShipBuilder](https://app.wowssb.com/) 相关参数以 15.10.1 游戏数据为参考。模型采用的近似值集中在 [tools/data.cjs](tools/data.cjs)，与面板快照的版本有差异。游戏机制可参阅 [操舰说明](https://wiki.worldofwarships.com/Ship:Maneuvering) 和 [游戏百科](https://wiki.worldofwarships.com/Ship:Torpedoes)。
- `data/ids.json` 记录检索范围及排列。拼音检索表用 [pypinyin 0.55.0](https://github.com/mozillazg/python-pinyin) 生成后作了舰名读音修正，附 [MIT 许可](notices/pypinyin.txt)。软件运行和一般构建无需 Python。
- `data/results.json` 与 `data/rings.json` 是本项目的游戏推演结果，`data/replays.json` 选取了启动时可直接回放的组合。没有收集用户使用记录或战斗录像。

### Windows

- [Microsoft.Web.WebView2 1.0.4191.47](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4191.47) 由构建脚本从 NuGet 下载。原包的 LICENSE 和 NOTICE 会随程序内嵌并在首次运行时展开到 `%LOCALAPPDATA%\FleetManeuver\Notices`。离线编译可提前把原包放至 `.cache/webview2-1.0.4191.47/webview2.nupkg`。
- 图标由项目脚本绘制，已附生成的 ICO。仅需重画图标时才需要 Python、NumPy 和 Pillow。
- Windows、Microsoft Edge、World of Warships 以及其他商标归各自权利人所有。本项目的 MIT 许可仅适用于本项目可授权的内容。
