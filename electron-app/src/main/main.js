const { app, BrowserWindow, ipcMain, sharedTexture } = require('electron');
const path = require('path');
const { ProducerManager } = require('./producer-manager');
const { TextureManager } = require('./texture-manager');
const { registerHandlers } = require('./ipc-handlers');

// Import the native addon
let sharedTextureAddon = null;
try {
  sharedTextureAddon = require('shared-texture-addon');
  console.log('Native addon loaded, version:', sharedTextureAddon.getVersion());
} catch (e) {
  console.error('Failed to load native addon:', e.message);
}

let mainWindow = null;

const producerManager = new ProducerManager();
const textureManager = new TextureManager(sharedTextureAddon, sharedTexture);

// Register IPC handlers
registerHandlers(ipcMain, producerManager, textureManager, () => mainWindow, sharedTextureAddon);

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  producerManager.stop();
  textureManager.releaseTexture();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  producerManager.stop();
  textureManager.releaseTexture();
});

console.log('Electron main process started');
console.log('Native addon available:', sharedTextureAddon ? 'yes' : 'no');
console.log('sharedTexture module available:', typeof sharedTexture !== 'undefined' ? 'yes' : 'no');
