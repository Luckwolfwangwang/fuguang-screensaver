# 邦布屏保 · Fuguang Bangboo Screensaver

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0aa1dd)](https://github.com/Luckwolfwangwang/fuguang-screensaver)
[![electron](https://img.shields.io/badge/electron-45.1.0-2b2e3a)](https://www.electronjs.org/)

一个给 Windows 用的全屏屏保：**大钟 + 天气 + 自动排好的今日时间表**，中间站着飚速布和鲨牙布。
空闲到点自动铺满屏幕，动一下鼠标就退回去。

![邦布屏保](docs/preview-screensaver.png)

## 这一版长什么样

**绝区零那套视觉语言**：墨黑底 + 纸白 + 荧光青柠 `#d8fa00`，Impact 数字、斜切块、网点、45° 斜纹、硬偏移阴影、等宽 `//` 小标签。不是一块纯黑的屏，而像绳网终端的一屏海报。

- **左边**：`// TIME.NOW` 大钟（Impact 数字，冒号是青柠）、日期星期、两项计数（已排任务 / 专注时长），底部一张歪 1.2° 的天气卡（当前温度、图标、高低温、未来 6 小时、体感与日出日落）
- **中间**：**直接用你给的两张原图**做贴图（抠掉白底、带透明通道的 WebP，约 253 KB），只做果冻式压扁/拉长，不重绘 —— 飚速布站中间，鲨牙布小一号在旁边，脚下是黄黑警示条，头顶一张纸白贴纸写着"现在/下一项"
- **右边**：`// TODAY.PLAN` **自动时间表**，把今天的预约和任务排成一条时间线，标出现在、固定日程、四象限、顺延天数和休息
- **多屏**：主屏完整版，副屏只留大钟和一对小邦布
- **留白**：四周 6–7vmin 安全边距，所有内容都留出呼吸空间，不会贴边被切

| 自动时间表 · 空状态 | 打瞌睡 | 副屏 |
| --- | --- | --- |
| ![空状态](docs/preview-empty.png) | ![瞌睡](docs/preview-sleepy.png) | ![副屏](docs/preview-secondary.png) |

## 时间表是怎么"自动排"的

`src/plan.js` 把今天的预约和任务排成一条时间线，规则简单可解释：

1. **固定日程不动**：预约按原时间占位（默认 45 分钟），前面再留 10 分钟赶路/进会议
2. **任务排序**：重要紧急 > 重要 > 紧急 > 其他；同档里先清"顺延更久"的旧账，再优先排预计用时更长的大石头
3. **填空隙**：每项任务放进最早能装下它的空隙（没写用时按 30 分钟，15–120 分钟封顶）；装不进任何空隙的会明确列成 **未排入 N 项**，而不是硬塞
4. **每 90 分钟专注插 10 分钟休息**
5. 排到 **计划结束时间**（设置里可改，默认 22:00）为止

时间表会随当前时间刷新：正在进行的标青柠 `NOW`，已过的好淡并划线，未来的按顺序排。

![设置](docs/preview-settings.png)

## 轻量：屏保开着也不烧电

- **没有 canvas、没有 rAF 循环**：背景的网点、斜纹、大字全是静态 CSS，不再每帧重绘星空
- **没有毛玻璃**：去掉所有 `backdrop-filter` / 大面积 `blur`，层级靠 1px 描边和硬偏移阴影，GPU 几乎不参与
- 只有**两个合成层动画**在跑（两只邦布的 `transform` 缩放），剩下一帧一次、只改文字的时间刷新
- 图片总共约 253 KB（WebP 有损 + 透明），抠图脚本在 `tools/make-mascots.py`
- 天气 20 分钟才请求一次，断网用缓存；设置里还有「减少动画」一键全关
- 行程数据只在显示层更新，不写不建索引

## 两种启动方式

### A. 空闲自动启动（默认）

程序常驻托盘，用 Windows 的空闲计时器监测：空闲满 N 分钟（默认 5，1–30 可调）就把所有显示器铺满。
任何鼠标、滚轮、键盘、触摸动作都会立刻唤醒。也可以手动呼出：托盘单击、托盘菜单「立即预览屏保」，或热键 **Ctrl + Alt + B**。

### B. 注册成系统的 Windows 屏保

设置页 →「Windows 屏保」→「设为系统屏保」，会写 `HKCU\Control Panel\Desktop` 的 `SCRNSAVE.EXE` / `ScreenSaveActive` / `ScreenSaveTimeOut`，并在 `%LOCALAPPDATA%\FuguangScreensaver\` 放一个 `.scr` 启动器。取消就点同一个按钮。

> 实话：Win + L 之后的登录界面是微软锁死的，第三方程序无法覆盖；能做到的是"待机后全屏覆盖"或交给 Windows 屏保机制，一动就退。

## 安装 / 运行

```powershell
# 便携版
# 解压 fuguang-screensaver-portable-*.zip，双击 FuguangScreensaver.exe

# 源码
npm install
npm start

# 打包 / 测试
npm run package
npm test
```

## 数据来源与隐私

- **日程**：只读 `%APPDATA%\FuguangTodo\data.json`（[浮光待办](https://github.com/Luckwolfwangwang/fuguang-todo) 的数据文件）；读取今天的预约、今日与顺延的待办、当天打卡；**从不写入**
- **天气**：[Open-Meteo](https://open-meteo.com/)，免费免 key，只发送经纬度，默认 **北京·中关村**（39.9836, 116.3165）
- **缓存**：`%APPDATA%\FuguangScreensaver\weather-cache.json`，20 分钟有效；断网显示缓存值并标注
- **设置**：`%APPDATA%\FuguangScreensaver\settings.json`，坏了自动改名 `.broken` 并回默认值

## 项目结构

```
fuguang-screensaver/
├─ src/
│  ├─ main.js           主进程：空闲监测、多屏窗口、托盘、屏保注册
│  ├─ preload.js        渲染层桥
│  ├─ schedule.js       把浮光待办数据加工成"今天"模型
│  ├─ plan.js           自动时间表：固定日程 + 任务排序 + 空隙填充 + 休息
│  ├─ weather.js        Open-Meteo 请求、缓存、断网降级
│  ├─ settings.js       设置校验与默认值（含计划结束时间 / 默认任务时长）
│  ├─ scr-launcher.cs   .scr 小启动器
│  └─ renderer/
│     ├─ index.html     屏保场景
│     ├─ scene.css      绝区零风格：墨黑/纸白/青柠、网点、斜纹、硬阴影
│     ├─ scene.js       渲染、情绪、时间表、任意键唤醒、浏览器独立演示
│     ├─ settings.html  设置窗口
│     ├─ settings.css
│     ├─ settings.js
│     └─ assets/mascots/  飚速布 / 鲨牙布 透明贴图（WebP）
├─ assets/              图标与 .scr 启动器
├─ test/                35 个 node:test 用例
├─ tools/               抠图/图标生成、.scr 编译、便携版组装
└─ docs/                截图
```

## 关于图片与版权

两只邦布是《绝区零》的角色，**版权归米哈游（miHoYo / HoYoverse）所有**。

- 仓库和 Release **不分发角色原图**：`src/renderer/assets/mascots/*.webp` 被 `.gitignore` 排除，打包时默认也会删掉；
- 截图里能看到它们，是因为作者本机放了自己的图 —— **作者版本只作为效果参考**；
- 下载者想看到邦布，请用**你自己有权使用的图片**放到 `src/renderer/assets/mascots/`（`racer.webp` / `shark.webp`，带透明通道的 WebP/PNG 都行）；没放图时会显示 `YOUR BANGBOO` 占位框，不会报错；
- 作者本人打私有包时才用 `node tools/pack-portable.js --out "..\邦布屏保" --with-mascots` 带上自己的图。

代码本身 MIT，随便改；角色形象不随 MIT 授权。

## 双击没反应？屏幕没东西？

先看 `%APPDATA%\FuguangScreensaver\app.log`：

- **连这个目录都没有** → 程序在跑我们的代码之前就被挡住了。最常见的原因是程序所在文件夹（或它的上级）被标成了 **Low 完整性级别**，Chromium 会直接崩（0xc0000409 / 0x80000003）。在本程序目录运行一次：

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File tools\fix-permissions.ps1 -Path .
  ```

  打包脚本 `tools/pack-portable.js` 现在也会自动做这一步。

- **日志里有 `ready`，但屏幕没反应** → 正常，它在托盘里（可能藏在 `^` 里）。双击 exe 会先预览一次屏保；之后用托盘单击或 `Ctrl + Alt + B`。
- **锁屏（Win + L）后看不到** → 这条做不到：Windows 的登录/锁屏界面不允许第三方覆盖。它做的是"待机（空闲）后全屏覆盖"，或者注册成系统屏保交给 Windows 调用。

## 已知限制

- 不能覆盖 Win + L 的登录界面（系统限制）
- 未签名 exe 可能触发 SmartScreen：点「更多信息 → 仍要运行」；部分安全软件对 `.scr` 注册敏感
- Windows 屏保设置里的"预览"按钮调用 `/p`，本程序会直接退出——请用托盘或 Ctrl+Alt+B 预览
- 天气依赖 Open-Meteo 连通性；断网时展示缓存
- 本仓库的截图是用同一份渲染代码在 Chromium 里渲染的（开发机的沙盒里 Electron 起不来）

## 更新记录

见 [CHANGELOG.md](CHANGELOG.md)。

## 作者

**Luckwolfwangwangzbs** · [GitHub](https://github.com/Luckwolfwangwang)

同一系列：[浮光抽屉](https://github.com/Luckwolfwangwang/fuguang-drawer) · [浮光待办](https://github.com/Luckwolfwangwang/fuguang-todo)

## License

[MIT](LICENSE)
