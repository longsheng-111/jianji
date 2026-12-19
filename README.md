# 简记 · 生活记账

一款为日常开销管控而做的 Windows 桌面记账程序：简约、离线、无需注册，数据只存本机。

![简记概览页（示例账本）](docs/screenshots/02-概览.png)

## 主要功能

- **记一笔**：支出 / 收入，金额校验，分类，日期，支付账户，**备注（写明用途）**，`Ctrl+N` 快捷打开。
- **概览**：月度支出 / 收入 / 结余 / 今日支出，预算进度环、分类构成、最近记录、月份切换。
- **余额校准**：直接输入现在实际可用的余额作为新起点；之后新记的收支自动增减余额，补记更早日期的旧账不会重复影响余额，历史流水、统计和预算保持原样。概览直接显示当前余额，可随时重新校准。
- **明细**：按日分组与小计，搜索备注 / 分类 / 账户，收支与分类筛选，点击编辑或删除。
- **统计**：任选参与统计的分类模块；本月 / 上月 / 近 3 月 / 本年；环形图、趋势柱状图、预算节奏提示、消费洞察。
- **预算**：每月总预算 + 分类预算；剩余可用、日均可用、分类进度与超支预警。
- **自定义**：分类名称 / 图标 / 颜色，自建分类；自建支付账户。
- **数据管理**：自动本地保存 + `.bak` 备份；JSON 完整备份与恢复（包含余额校准）；CSV（带 BOM）导出；清除示例数据 / 清空流水。
- **桌面体验**：独立可执行程序、自定义应用图标、桌面与开始菜单快捷方式、窗口可拖动 / 可调整大小。

完整功能与使用说明见 [使用说明.md](使用说明.md)。

## 安装后的位置

- 桌面快捷方式：`桌面\简记.lnk`
- 开始菜单：`开始菜单\程序\简记.lnk`
- 程序目录：`%LOCALAPPDATA%\Programs\JianJi\JianJi.exe`
- 账本数据：`%APPDATA%\简记\ledger-data.json`（首次实际记账后生成）

## 开发与测试

要求：Windows 10/11 x64、Node.js ≥ 22.12（开发时使用 Node 24）。运行时不需要 Node.js。

```powershell
# 安装开发依赖（下载 Electron；网络较慢时可先设置 ELECTRON_MIRROR）
npm install

# 开发模式启动
npm start

# 数据模型单元测试（18 项）
npm test

# 真实桌面窗口的端到端测试（34 项）
npm run test:ui

# 主数据损坏后的自动恢复测试
npm run test:recovery

# 打包为独立程序（release\JianJi-win32-x64\JianJi.exe）
npm run package

# 安装到当前用户目录并创建桌面、开始菜单快捷方式
powershell -ExecutionPolicy Bypass -File scripts\install-shortcut.ps1
```

> 在无桌面会话或受限终端中，Electron 自动化测试可能需要加 `--no-sandbox`（测试脚本已处理）；正式快捷方式不带该参数。

## 结构

```text
electron/         主进程（窗口、存储、导入导出、IPC）与 preload 安全桥接
src/              界面：index.html、styles.css、js/{app,model,icons}.js
assets/           应用图标（ico / png）
scripts/          图标生成、打包、安装快捷方式
tests/            单元测试、端到端测试、备份恢复测试
docs/screenshots/ 界面截图（示例账本）
release/          打包输出
```

数据格式版本为 2（`schemaVersion: 2`），完全兼容版本 1 的旧账本：旧数据首次加载时余额校准为未设置状态，不会改动任何原有流水。所有金额以整数「分」保存。数据文件写入采用「临时文件 + 带重试的原子替换」，并把上一份有效文件保留为 `.bak`。

## 隐私

- 应用代码不发起任何网络请求，不需要账号，不含遥测或云同步。
- 界面使用 Content-Security-Policy 禁止连接外部网络。
- Electron 窗口启用 `contextIsolation`、关闭 `nodeIntegration`、启用 `sandbox`，渲染进程只能通过 preload 暴露的有限接口读写本机。
