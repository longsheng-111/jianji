const { app, BrowserWindow, ipcMain, dialog, shell, Menu, screen } = require('electron');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');

const APP_NAME = '简记';
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const MAX_EXPORT_CHARS = 25 * 1024 * 1024;

// 数据目录：正式运行保存在 %APPDATA%\简记；自动化测试时可隔离到临时目录。
const testDataDir = process.env.JIANJI_USER_DATA_DIR;
if (testDataDir) {
  app.setPath('userData', path.resolve(testDataDir));
} else {
  app.setName(APP_NAME);
  app.setPath('userData', path.join(app.getPath('appData'), APP_NAME));
}

app.setAppUserModelId('com.jianji.life-ledger');
app.commandLine.appendSwitch('lang', 'zh-CN');

let mainWindow = null;

function dataFile() {
  return path.join(app.getPath('userData'), 'ledger-data.json');
}

function readJsonFile(file) {
  let text = fs.readFileSync(file, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return JSON.parse(text);
}

async function replaceFileWithRetry(from, to) {
  let lastError;
  // Windows 上杀毒软件、搜索索引或同步工具可能短暂占用刚写入的文件，
  // 遇到 EPERM / EBUSY / EACCES 时稍等并重试，避免一次瞬时占用导致保存失败。
  for (let attempt = 0; attempt < 7; attempt++) {
    try {
      await fsp.rename(from, to);
      return;
    } catch (error) {
      lastError = error;
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) break;
      await new Promise(resolve => setTimeout(resolve, 25 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function registerIpc() {
  ipcMain.handle('ledger:load', async () => {
    const file = dataFile();
    const backup = `${file}.bak`;
    if (!fs.existsSync(file)) {
      if (fs.existsSync(backup)) {
        try {
          return { data: readJsonFile(backup), recovered: true, path: file };
        } catch { /* 无可用数据，交给首次启动流程 */ }
      }
      return { data: null, recovered: false, path: file };
    }
    try {
      return { data: readJsonFile(file), recovered: false, path: file };
    } catch (error) {
      if (fs.existsSync(backup)) {
        try {
          return { data: readJsonFile(backup), recovered: true, path: file };
        } catch { /* 继续返回错误 */ }
      }
      return { data: null, recovered: false, path: file, error: '账本文件无法读取' };
    }
  });

  ipcMain.handle('ledger:save', async (_event, data) => {
    try {
      if (!data || typeof data !== 'object') return { ok: false, error: '保存内容无效' };
      const text = JSON.stringify(data, null, 2);
      if (text.length > MAX_EXPORT_CHARS) return { ok: false, error: '账本数据过大' };
      const file = dataFile();
      const dir = path.dirname(file);
      await fsp.mkdir(dir, { recursive: true });
      if (fs.existsSync(file)) {
        try {
          readJsonFile(file);
          await fsp.copyFile(file, `${file}.bak`);
        } catch { /* 原文件损坏时不用它覆盖备份 */ }
      }
      const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
      await fsp.writeFile(tmp, text, 'utf8');
      await replaceFileWithRetry(tmp, file);
      return { ok: true, path: file };
    } catch (error) {
      console.error('[ledger] 保存失败：', error);
      return { ok: false, error: error && error.message ? error.message : '未知错误' };
    }
  });

  ipcMain.handle('ledger:export', async (_event, payload) => {
    try {
      if (!payload || typeof payload !== 'object' || typeof payload.content !== 'string') {
        return { ok: false, error: '导出内容无效' };
      }
      if (payload.content.length > MAX_EXPORT_CHARS) return { ok: false, error: '导出内容过大' };
      const kind = payload.kind === 'csv' ? 'csv' : 'json';
      const fallback = kind === 'csv' ? '简记明细.csv' : '简记备份.json';
      const base = path.basename(String(payload.defaultName || fallback)).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
      const filters = kind === 'csv'
        ? [{ name: 'CSV 表格', extensions: ['csv'] }]
        : [{ name: '简记备份', extensions: ['json'] }];
      let target;
      if (process.env.JIANJI_TEST_EXPORT_DIR) {
        target = path.join(path.resolve(process.env.JIANJI_TEST_EXPORT_DIR), base);
      } else {
        const result = await dialog.showSaveDialog(mainWindow, {
          title: kind === 'csv' ? '导出收支明细 CSV' : '导出简记备份',
          defaultPath: path.join(app.getPath('documents'), base),
          filters
        });
        if (result.canceled || !result.filePath) return { ok: false, canceled: true };
        target = result.filePath;
      }
      if (kind === 'csv' && !target.toLowerCase().endsWith('.csv')) target += '.csv';
      if (kind === 'json' && !target.toLowerCase().endsWith('.json')) target += '.json';
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await fsp.writeFile(target, payload.content, 'utf8');
      return { ok: true, path: target };
    } catch (error) {
      return { ok: false, error: error && error.message ? error.message : '导出失败' };
    }
  });

  ipcMain.handle('ledger:import', async () => {
    try {
      let source;
      if (process.env.JIANJI_TEST_IMPORT_FILE) {
        source = path.resolve(process.env.JIANJI_TEST_IMPORT_FILE);
      } else {
        const result = await dialog.showOpenDialog(mainWindow, {
          title: '导入简记备份',
          properties: ['openFile'],
          filters: [{ name: '简记备份', extensions: ['json'] }]
        });
        if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
        source = result.filePaths[0];
      }
      const stat = await fsp.stat(source);
      if (!stat.isFile()) return { ok: false, error: '请选择备份文件' };
      if (stat.size > MAX_IMPORT_BYTES) return { ok: false, error: '备份文件过大，无法导入' };
      let text = await fsp.readFile(source, 'utf8');
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        return { ok: false, error: '文件不是有效的 JSON 备份' };
      }
      return { ok: true, data, path: source };
    } catch (error) {
      return { ok: false, error: error && error.message ? error.message : '读取备份失败' };
    }
  });

  ipcMain.handle('ledger:info', async () => ({
    version: app.getVersion(),
    dataPath: dataFile(),
    isPackaged: app.isPackaged
  }));

  ipcMain.handle('ledger:open-folder', async () => {
    try {
      const dir = path.dirname(dataFile());
      await fsp.mkdir(dir, { recursive: true });
      const error = await shell.openPath(dir);
      return { ok: !error, error: error || undefined };
    } catch (error) {
      return { ok: false, error: error && error.message ? error.message : '无法打开文件夹' };
    }
  });
}

function createWindow() {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.min(1320, Math.max(1120, workArea.width - 40));
  const height = Math.min(840, Math.max(720, workArea.height - 24));
  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    backgroundColor: '#F4F6F1',
    title: '简记 · 生活记账',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#F4F6F1',
      symbolColor: '#3E4C43',
      height: 40
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (process.env.JIANJI_START_HIDDEN !== '1') {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpc();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
