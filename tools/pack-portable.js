'use strict';

/**
 * Builds the portable Windows folder without electron-packager.
 *
 * electron-packager normally does three things: copy the Electron runtime,
 * put the app into resources/app, then patch the exe icon/version with resedit.
 * Here we do the same by hand because this machine's sandbox cannot spawn the
 * packager's helper processes. resedit is pure JavaScript, so it still works.
 *
 * Usage:
 *   node tools/pack-portable.js --out "D:\...\邦布屏保" --dist "<electron dist folder>"
 */

const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT = path.join(__dirname, '..');
const APP_FILES = ['package.json', 'LICENSE', 'src', 'assets'];
const PRODUCT_NAME = '邦布屏保';
const EXE_NAME = 'FuguangScreensaver';

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const value = argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[index + 1] : 'true';
      args[key] = value;
      if (value !== 'true') index += 1;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const outDir = path.resolve(args.out || path.join(ROOT, '..', PRODUCT_NAME));
const distDir = path.resolve(args.dist || path.join(ROOT, '..', 'fuguang-todo', 'node_modules', 'electron', 'dist'));
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

if (!fs.existsSync(path.join(distDir, 'electron.exe'))) {
  console.error(`找不到 Electron 运行时：${distDir}`);
  process.exit(1);
}

console.log(`packing ${PRODUCT_NAME} ${version}`);
console.log(`  from ${distDir}`);
console.log(`  to   ${outDir}`);

// 1. clean destination
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 2. copy the runtime
for (const entry of fs.readdirSync(distDir)) {
  fs.cpSync(path.join(distDir, entry), path.join(outDir, entry), { recursive: true });
}

// 3. rename the executable and drop the default app
const fromExe = path.join(outDir, 'electron.exe');
const toExe = path.join(outDir, `${EXE_NAME}.exe`);
if (fs.existsSync(fromExe)) fs.renameSync(fromExe, toExe);
fs.rmSync(path.join(outDir, 'resources', 'default_app.asar'), { force: true });

// 4. the app itself
const appDir = path.join(outDir, 'resources', 'app');
fs.mkdirSync(appDir, { recursive: true });
for (const entry of APP_FILES) {
  const source = path.join(ROOT, entry);
  if (!fs.existsSync(source)) {
    console.error(`缺少打包文件：${entry}`);
    process.exit(1);
  }
  fs.cpSync(source, path.join(appDir, entry), { recursive: true });
}

// 4b. mascot images are copyrighted character art: only the author's private
// build may include them. Public builds ship the placeholder board instead.
const mascotDir = path.join(appDir, 'src', 'renderer', 'assets', 'mascots');
const withMascots = args['with-mascots'] === 'true';
if (fs.existsSync(mascotDir)) {
  const images = fs.readdirSync(mascotDir).filter((name) => /\.(webp|png|jpe?g)$/i.test(name));
  if (!withMascots) {
    for (const name of images) fs.rmSync(path.join(mascotDir, name));
    console.log(`  mascot images removed for public build (${images.length})`);
  } else {
    console.log(`  mascot images included: ${images.join(', ')}`);
  }
}

// 4c. Windows permissions: a Low-integrity parent folder makes Chromium crash
// before any of our code runs, so raise the folder to Medium after copying.
function fixPermissions() {
  if (process.platform !== 'win32') return;
  const who = `${process.env.USERDOMAIN || ''}\\${process.env.USERNAME || ''}`;
  const { execFileSync } = require('child_process');
  try {
    execFileSync('icacls', [outDir, '/grant', `${who}:(OI)(CI)F`, '/T', '/C'], { stdio: 'ignore' });
    execFileSync('icacls', [outDir, '/setintegritylevel', '(OI)(CI)Medium', '/T', '/C'], { stdio: 'ignore' });
    console.log('  permissions fixed (full control + Medium integrity)');
  } catch (error) {
    console.warn('  could not fix folder permissions:', error.message);
  }
}

// 5. icon + version strings (resedit is pure JS, loaded through its async CJS shim)
async function patchExe() {
  try {
    const requireFromTodo = createRequire(path.join(ROOT, '..', 'fuguang-todo', 'package.json'));
    const ResEdit = await requireFromTodo('resedit/cjs').load();
    const exeBuffer = fs.readFileSync(toExe);
    const executable = ResEdit.NtExecutable.from(exeBuffer, { ignoreCert: true });
    const resource = ResEdit.NtExecutableResource.from(executable);

    // drop Electron's own version block (RT_VERSION = 16) so Explorer shows ours
    for (let index = resource.entries.length - 1; index >= 0; index -= 1) {
      if (resource.entries[index].type === 16) resource.entries.splice(index, 1);
    }

    const icoPath = path.join(ROOT, 'assets', 'icon.ico');
    if (fs.existsSync(icoPath)) {
      const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
      ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
        resource.entries,
        1,
        1033,
        iconFile.icons.map((icon) => icon.data),
      );
    }

    const [major, minor, patch] = version.split('.').map((value) => Number(value) || 0);
    const versionInfo = ResEdit.Resource.VersionInfo.createEmpty();
    versionInfo.setFileVersion(major, minor, patch, 0);
    versionInfo.setProductVersion(major, minor, patch, 0);
    versionInfo.setStringValues({ lang: 1033, codepage: 1200 }, {
      ProductName: PRODUCT_NAME,
      FileDescription: `${PRODUCT_NAME} · Bangboo Screensaver`,
      CompanyName: 'Luckwolfwangwangzbs',
      LegalCopyright: 'MIT License',
      OriginalFilename: `${EXE_NAME}.exe`,
      InternalName: EXE_NAME,
      FileVersion: version,
      ProductVersion: version,
    });
    versionInfo.outputToResourceEntries(resource.entries);
    resource.outputResource(executable);
    fs.writeFileSync(toExe, Buffer.from(executable.generate()));
    console.log('  icon + version info patched');
  } catch (error) {
    console.warn('  skipped icon/version patch:', error.message);
  }
}

// 6. readme for the portable folder + sanity checks, after the async patch
async function finish() {
  await patchExe();
  fixPermissions();

const guide = `邦布屏保 v${version} · 使用说明
========================

启动
  双击本文件夹里的 ${EXE_NAME}.exe：会立刻预览一次屏保，动一下鼠标就退出，
  之后缩在右下角托盘里（可能在 ^ 里）。托盘单击 = 再预览一次；Ctrl + Alt + B 也可以。
  想一开机就挂着：托盘 →「开机自启」，登录后只驻留托盘、不弹窗。

设置
  右键托盘图标 →「设置…」。
  可以改：空闲多久启动（默认 5 分钟）、只在主屏显示、天气城市、显示哪些内容、
  是否显示秒、减少动画、开机自启、是否注册成 Windows 系统屏保。

日程从哪来
  只读取「浮光待办」的数据文件：
    %APPDATA%\\FuguangTodo\\data.json
  不会修改它；没装浮光待办时，右侧会提示"没有读到浮光待办的数据"。

右侧的时间表
  不用自己排：预约按原时间钉在时间线上，任务按「重要紧急 → 顺延更久 → 用时更长」
  自动填进空隙，每 90 分钟插 10 分钟休息；装不下的会写成"未排入 N 项"。
  在设置里可以改「计划排到几点」和「没写用时的任务按多久排」。

中间的两只邦布（默认不带图）
  两张贴图是《绝区零》的角色，版权归米哈游，所以发布版里不带图，界面会显示
  YOUR BANGBOO 占位框。想显示，请放你自己有权使用的图片到：
    resources\app\src\renderer\assets\mascots\racer.webp
    resources\app\src\renderer\assets\mascots\shark.webp
  带透明背景的 WebP/PNG 都行，竖版更好看。详细说明见同目录 README.md。

双击没反应？
  1) 先看 %APPDATA%\FuguangScreensaver\app.log 有没有内容；
     完全没有这个目录 = 程序在启动前就被系统挡住了。
  2) 常见原因是文件夹被标成了 Low 完整性级别（Chromium 会直接崩）。
     在本程序所在目录打开 PowerShell 运行：
       powershell -NoProfile -ExecutionPolicy Bypass -File tools\fix-permissions.ps1 -Path .
     然后重新双击。
  3) 如果被杀软/SmartScreen 拦了，点「更多信息 → 仍要运行」。

天气
  Open-Meteo（免费、无需 key），默认北京·中关村。
  断网时显示上一次的缓存值，并标注"离线缓存"。

关于"锁屏"
  Windows 的登录/锁屏界面（Win + L 之后那层）不允许第三方程序覆盖，
  所以本程序做的是"待机后全屏覆盖"，体验和屏保一致；也可以注册为系统屏保，
  交给 Windows 自己调用。

数据与缓存
  %APPDATA%\\FuguangScreensaver\\settings.json      设置
  %APPDATA%\\FuguangScreensaver\\weather-cache.json 天气缓存
  %APPDATA%\\FuguangScreensaver\\app.log             运行日志

注意
  未签名 exe 可能触发 SmartScreen：点「更多信息 → 仍要运行」。
  便携版必须保留 resources 文件夹，不能只复制 exe。
`;
fs.writeFileSync(path.join(outDir, '使用说明.txt'), guide, 'utf8');

// 7. sanity check
const required = [
  path.join(outDir, `${EXE_NAME}.exe`),
  path.join(outDir, 'resources', 'app', 'src', 'main.js'),
  path.join(outDir, 'resources', 'app', 'assets', 'icon.ico'),
  path.join(outDir, 'resources', 'app', 'src', 'renderer', 'index.html'),
];
for (const file of required) {
  if (!fs.existsSync(file)) {
    console.error(`打包结果缺少：${file}`);
    process.exit(1);
  }
}
console.log('portable folder ready');
}

finish().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
