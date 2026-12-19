// 将「简记」打包为独立的 Windows 桌面程序（无需安装 Node.js）
import { packager } from '@electron/packager';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'release');
const zipDir = path.join(root, '.electron-cache', '39.8.10');
const zipFile = path.join(zipDir, 'electron-v39.8.10-win32-x64.zip');
const hasZip = fs.existsSync(zipFile);

const ignore = [
  /^\/\.npm-cache($|\/)/,
  /^\/\.electron-cache($|\/)/,
  /^\/\.test-data($|\/)/,
  /^\/\.cache($|\/)/,
  /^\/node_modules($|\/)/,
  /^\/release($|\/)/,
  /^\/tests($|\/)/,
  /^\/docs($|\/)/,
  /^\/scripts($|\/)/,
  /^\/README\.md$/,
  /^\/使用说明\.md$/,
  /^\/package-lock\.json$/,
  /^\/\.gitignore$/,
  /^\/debug\.log$/,
  /\.tmp$/
];

console.log('开始打包简记 1.0.0 (Electron 39.8.10, Windows x64)…');
const appPaths = await packager({
  dir: root,
  out: outDir,
  name: 'JianJi',
  executableName: 'JianJi',
  platform: 'win32',
  arch: 'x64',
  electronVersion: '39.8.10',
  appVersion: '1.0.0',
  buildVersion: '1.0.0',
  icon: path.join(root, 'assets', 'icon.ico'),
  asar: true,
  prune: false,
  overwrite: true,
  derefSymlinks: true,
  ignore,
  quiet: true,
  ...(hasZip ? { electronZipDir: zipDir } : {
    download: { mirrorOptions: { mirror: 'https://npmmirror.com/mirrors/electron/' } }
  }),
  win32metadata: {
    CompanyName: '简记',
    FileDescription: '简记 · 生活记账',
    ProductName: '简记',
    OriginalFilename: 'JianJi.exe',
    InternalName: 'JianJi',
    'requested-execution-level': 'asInvoker'
  }
});

for (const appPath of appPaths) {
  const exe = path.join(appPath, 'JianJi.exe');
  console.log('打包完成：', exe);
  console.log('可执行文件存在：', fs.existsSync(exe));
  console.log('体积（MB）：', (fs.statSync(exe).size / 1024 / 1024).toFixed(1));
}
