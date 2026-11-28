# 邦布屏保 · Fuguang Bangboo Screensaver

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0aa1dd)](https://github.com/Luckwolfwangwang/fuguang-screensaver)
[![electron](https://img.shields.io/badge/electron-45.1.0-2b2e3a)](https://www.electronjs.org/)

一个给 Windows 用的全屏玻璃风屏保：**大钟 + 天气 + 今天的日程**，中间站着一只原创矢量邦布。
空闲到点自动铺满屏幕，动一下鼠标就退回去，安安静静不打扰。

![邦布屏保](docs/preview-screensaver.png)

## 它长什么样

- **左边**：超大等宽时间（秒可关）、日期星期、实时天气（当前温度、天气图标、今日高低温、未来 6 小时、体感与日出日落）
- **中间**：一对果冻邦布。**飚速布**（兔耳头盔、皮边护目镜、黄色赛车服、波点领巾）站中间，**鲨牙布**（鲨鱼头套、大嘴獠牙、黄眼圈、SHARK 贴纸）在旁边晃——落地压扁、起跳拉长，耳朵 / 护目镜 / 领巾 / 鲨鱼尾巴全都带二段跟随，QQ 弹弹；夜深了会打瞌睡冒 Zzz，快到日程时会弹得更快、护目镜闪一下
- **右边**：今天的预约（按时间排序，"现在 / 下一项 / 已完成 / 已过"）＋今日待办（四象限配色、顺延天数）＋习惯打卡进度
- **多显示器**：主屏显示完整版，其他屏只留大钟和邦布
- **夜间**：19:00 后自动切到更深的星空夜色调

| 空状态 | 打瞌睡 |
| --- | --- |
| ![空状态](docs/preview-empty.png) | ![瞌睡](docs/preview-sleepy.png) |

## 两种启动方式

### A. 空闲自动启动（默认）

程序常驻托盘，用 Windows 的空闲计时器监测：**空闲满 N 分钟**（默认 5，设置里 1–30 可调）就把所有显示器铺满。
任何鼠标、滚轮、键盘、触摸动作都会立刻唤醒。也可以随时手动呼出：

- 托盘图标单击，或托盘菜单「立即预览屏保」
- 热键 **Ctrl + Alt + B**

### B. 注册成系统的 Windows 屏保

设置页 →「Windows 屏保」→「设为系统屏保」。它会：

1. 把 `FuguangScreensaver.scr`（一个小启动器）放进 `%LOCALAPPDATA%\FuguangScreensaver\`
2. 在 `HKCU\Control Panel\Desktop` 写入 `SCRNSAVE.EXE`、`ScreenSaveActive=1`、`ScreenSaveTimeOut`
3. 之后 Windows 待机到时间会自己调用它，在「设置 → 个性化 → 锁屏界面 → 屏幕保护程序」里也能看到

想撤销就点同一个按钮变成「取消系统屏保」。

> **关于"锁屏"的实话**：Win + L 之后的登录界面是微软锁死的，任何第三方程序都不能覆盖，所以没有软件能"在锁屏界面上显示"。能做到的就是上面两条：待机后全屏覆盖（体验和屏保一致），或者交给 Windows 自己的屏保机制。这个程序和 Windows 自带屏保一样，**一键/一动就退出**。

## 安装 / 运行

### 直接使用（推荐）

1. 解压 `fuguang-screensaver-portable-1.0.0-win-x64.zip`
2. 双击 `FuguangScreensaver.exe`
3. 第一次运行会直接预览一次屏保，动一下鼠标就退出，之后缩在右下角托盘里
4. 右键托盘 →「设置…」可以改空闲时长、城市、显示内容

### 从源码运行

```powershell
cd fuguang-screensaver
npm install
npm start
```

### 打包便携版

```powershell
npm run package
# 输出 release\邦布屏保-win32-x64\
```

### 生成图标与 .scr 启动器

```powershell
npm run icon   # assets/icon.png + icon.ico（需要 Python + Pillow）
npm run scr     # assets/FuguangScreensaver.scr（用 .NET Framework 的 csc 编译）
```

### 测试

```powershell
npm test
```

## 操作速查

| 操作 | 效果 |
| --- | --- |
| 鼠标 / 键盘 / 滚轮 | 唤醒，屏保立即消失 |
| Ctrl + Alt + B | 立刻预览屏保 |
| 托盘单击 | 立刻预览屏保 |
| 托盘 →「空闲自动启动」 | 暂停/恢复空闲触发（临时关掉屏保） |
| 托盘 →「设置…」 | 打开设置窗口 |
| 托盘 →「开机自启」 | 登录后驻留托盘，不弹窗 |
| 托盘 →「退出」 | 完全退出 |

## 数据来源与隐私

- **日程**：只读 `%APPDATA%\FuguangTodo\data.json`（[浮光待办](https://github.com/Luckwolfwangwang/fuguang-todo) 的数据文件）。读取今天的预约、今日与顺延的待办、当天打卡；**从不写入**，没装浮光待办也能正常显示空状态。
- **天气**：[Open-Meteo](https://open-meteo.com/)，免费、无需 API key，只发送经纬度。默认 **北京·中关村**（39.9836, 116.3165），设置里可换城市或填自定义坐标。
- **缓存**：天气写 `%APPDATA%\FuguangScreensaver\weather-cache.json`，20 分钟内不重复请求；断网时继续显示上一次读数并标注"离线缓存"，不会卡住屏保。
- **设置**：`%APPDATA%\FuguangScreensaver\settings.json`，纯文本，坏了会自动改名 `.broken` 并回到默认值。
- 不联网上报任何数据，不收集任何个人信息。

## 项目结构

```
fuguang-screensaver/
├─ src/
│  ├─ main.js           主进程：空闲监测、多屏窗口、托盘、屏保注册、截图
│  ├─ preload.js        渲染层与主进程之间的桥
│  ├─ schedule.js       把浮光待办数据加工成"今天"模型（纯函数）
│  ├─ weather.js        Open-Meteo 请求、缓存、断网降级（纯函数 + 服务）
│  ├─ settings.js       设置的校验、持久化、城市预设
│  ├─ scr-launcher.cs   .scr 小启动器（Windows 调用它，它再拉起主程序）
│  └─ renderer/
│     ├─ index.html     屏保场景：时钟 / 天气 / 邦布 / 日程面板
│     ├─ scene.css      玻璃质感、极光、星空、邦布动画
│     ├─ scene.js       渲染、情绪状态、任意键唤醒、浏览器独立演示
│     ├─ settings.html  设置窗口
│     ├─ settings.css
│     └─ settings.js
├─ assets/              图标与 .scr 启动器
├─ test/                node:test 用例（npm test）
├─ tools/               图标生成、.scr 编译
├─ docs/                截图
└─ scripts/capture.js   启动 Electron 抓 docs/preview-*.png
```

## 邦布是谁

邦布是《绝区零》里的吉祥物，这里画的是两只同人装扮：**飚速布**（赛车手兔耳头盔）和 **鲨牙布**（鲨鱼连体衣）。
没有抓取任何游戏素材：两只都是**用 SVG 现场画的原创矢量同人形象**，配色和造型参考了你给的设定图，代码 MIT，可以随便改。
想让它们换姿势或加第三只，改 `src/renderer/mascots.js` 的 SVG + `scene.css` 里的 `@keyframes` 就行。

## 已知限制

- 不能覆盖 Win + L 的登录界面（见上文），这是系统限制而不是缺陷。
- 未签名 exe 可能触发 SmartScreen：点「更多信息 → 仍要运行」；部分安全软件可能对 `.scr` 注册比较敏感。
- Windows 屏保设置里的"预览"按钮调用的是 `/p` 参数，本程序会直接退出——请用托盘或 Ctrl+Alt+B 预览。
- 天气依赖 Open-Meteo 能否连通；断网时展示缓存值。

## 更新记录

见 [CHANGELOG.md](CHANGELOG.md)。

## 作者

**Luckwolfwangwangzbs** · [GitHub](https://github.com/Luckwolfwangwang)

同一系列：[浮光抽屉](https://github.com/Luckwolfwangwang/fuguang-drawer) · [浮光待办](https://github.com/Luckwolfwangwang/fuguang-todo)

如果这只邦布陪你熬过几个夜晚，给个 ⭐ 就很开心了。

## License

[MIT](LICENSE)
