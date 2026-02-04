const { app, BrowserWindow, ipcMain, sharedTexture } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

// Import the native addon
let sharedTextureAddon = null;
try {
  sharedTextureAddon = require('shared-texture-addon');
  console.log('Native addon loaded, version:', sharedTextureAddon.getVersion());
} catch (e) {
  console.error('Failed to load native addon:', e.message);
}

// Producer process and state
let producerProcess = null;
let currentSurfaceId = null;
let currentSurfaceHandle = null;
let currentImportedTexture = null;
let mainWindow = null;

let frameMetrics = {
  framesReceived: 0,
  framesDropped: 0,
  lastTimestamp: 0,
};

/**
 * Start the texture producer process
 */
function startProducer(config = {}) {
  const producerPath = path.join(__dirname, '../../../cpp-texture-producer/build/texture-producer');

  const args = [];
  if (config.width) args.push('-w', String(config.width));
  if (config.height) args.push('-H', String(config.height));
  if (config.fps) args.push('-f', String(config.fps));
  if (config.pattern) args.push('-p', config.pattern);

  console.log('Starting producer:', producerPath, args.join(' '));

  producerProcess = spawn(producerPath, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // Handle stdout (JSON metadata)
  let buffer = '';
  producerProcess.stdout.on('data', data => {
    buffer += data.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop(); // Keep incomplete line in buffer

    for (const line of lines) {
      if (line.trim()) {
        try {
          const msg = JSON.parse(line);
          handleProducerMessage(msg);
        } catch (e) {
          console.error('Failed to parse producer message:', line);
        }
      }
    }
  });

  // Handle stderr (logs)
  producerProcess.stderr.on('data', data => {
    console.log('[Producer]', data.toString().trim());
  });

  producerProcess.on('exit', (code, signal) => {
    console.log(`Producer exited with code ${code}, signal ${signal}`);
    producerProcess = null;
  });

  producerProcess.on('error', err => {
    console.error('Producer error:', err);
  });
}

/**
 * Handle messages from the producer
 */
function handleProducerMessage(msg) {
  switch (msg.type) {
    case 'ready':
      console.log('Producer ready:', msg);
      currentSurfaceId = msg.surfaceId;
      break;

    case 'frame':
      frameMetrics.framesReceived++;
      frameMetrics.lastTimestamp = msg.timestamp;
      currentSurfaceId = msg.surfaceId;
      break;

    case 'shutdown':
      console.log('Producer shutdown, total frames:', msg.totalFrames);
      break;
  }
}

/**
 * Stop the producer process
 */
function stopProducer() {
  if (producerProcess) {
    producerProcess.kill('SIGTERM');
    producerProcess = null;
  }
  releaseCurrentTexture();
}

/**
 * Release the current imported texture
 */
function releaseCurrentTexture() {
  if (currentImportedTexture) {
    currentImportedTexture.release();
    currentImportedTexture = null;
  }
  if (currentSurfaceHandle) {
    currentSurfaceHandle.release();
    currentSurfaceHandle = null;
  }
}

/**
 * Import the current surface using Electron's sharedTexture API
 */
async function importCurrentSurface() {
  if (!sharedTextureAddon) {
    throw new Error('Native addon not available');
  }
  if (!currentSurfaceId) {
    throw new Error('No active surface ID from producer');
  }

  // Release previous handles
  releaseCurrentTexture();

  // Import IOSurface via native addon using surface ID (for cross-process lookup)
  currentSurfaceHandle = sharedTextureAddon.importSharedSurfaceById(currentSurfaceId);

  if (!currentSurfaceHandle || !currentSurfaceHandle.isValid) {
    throw new Error('Failed to import surface from ID: ' + currentSurfaceId);
  }

  console.log('Imported surface:', currentSurfaceHandle.width, 'x', currentSurfaceHandle.height);

  // Get the IOSurface as a Buffer for Electron's sharedTexture API
  const ioSurfaceBuffer = sharedTextureAddon.getIOSurfaceBuffer
    ? sharedTextureAddon.getIOSurfaceBuffer(currentSurfaceId)
    : null;

  // Import using Electron's sharedTexture module
  if (sharedTexture && ioSurfaceBuffer) {
    try {
      currentImportedTexture = sharedTexture.importSharedTexture({
        textureInfo: {
          pixelFormat: 'bgra',
          codedSize: {
            width: currentSurfaceHandle.width,
            height: currentSurfaceHandle.height,
          },
          handle: {
            ioSurface: ioSurfaceBuffer,
          },
        },
        allReferencesReleased: () => {
          console.log('All texture references released');
        },
      });
      console.log('Imported texture via sharedTexture module:', currentImportedTexture.textureId);
    } catch (e) {
      console.error('Failed to import via sharedTexture module:', e.message);
    }
  }

  return {
    width: currentSurfaceHandle.width,
    height: currentSurfaceHandle.height,
    pixelFormat: currentSurfaceHandle.pixelFormat,
    isValid: currentSurfaceHandle.isValid,
    textureId: currentImportedTexture?.textureId || null,
  };
}

/**
 * Send the current texture to the renderer
 */
async function sendTextureToRenderer() {
  if (!currentImportedTexture || !mainWindow) {
    throw new Error('No texture or window available');
  }

  const webContents = mainWindow.webContents;
  const frame = webContents.mainFrame;

  await sharedTexture.sendSharedTexture(
    {
      frame,
      importedSharedTexture: currentImportedTexture,
    },
    {
      width: currentSurfaceHandle.width,
      height: currentSurfaceHandle.height,
      timestamp: frameMetrics.lastTimestamp,
    }
  );
}

/**
 * Create the main window
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // Required for native addon access via preload
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  // Open DevTools in development
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC Handlers
ipcMain.handle('start-producer', async (_event, config) => {
  try {
    if (producerProcess) {
      stopProducer();
    }
    startProducer(config);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('stop-producer', async () => {
  stopProducer();
  return { success: true };
});

ipcMain.handle('request-frame', async () => {
  try {
    const surface = await importCurrentSurface();
    return {
      success: true,
      surface,
      metrics: { ...frameMetrics },
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('send-texture-to-renderer', async () => {
  try {
    await sendTextureToRenderer();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('get-video-frame', async () => {
  try {
    if (!currentImportedTexture) {
      throw new Error('No imported texture available');
    }
    const videoFrame = currentImportedTexture.getVideoFrame();
    return {
      success: true,
      hasVideoFrame: !!videoFrame,
      width: videoFrame?.codedWidth,
      height: videoFrame?.codedHeight,
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('get-surface-info', async () => {
  if (!sharedTextureAddon || !currentSurfaceId) {
    return null;
  }
  return sharedTextureAddon.getSurfaceInfoById(currentSurfaceId);
});

ipcMain.handle('get-metrics', async () => {
  return {
    framesReceived: frameMetrics.framesReceived,
    framesDropped: frameMetrics.framesDropped,
    producerRunning: producerProcess !== null,
    hasSurface: currentSurfaceHandle !== null && currentSurfaceHandle.isValid,
    hasImportedTexture: currentImportedTexture !== null,
  };
});

ipcMain.handle('addon-available', async () => {
  return sharedTextureAddon ? sharedTextureAddon.isAvailable() : false;
});

ipcMain.handle('shared-texture-available', async () => {
  return typeof sharedTexture !== 'undefined' && sharedTexture !== null;
});

// App lifecycle
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  stopProducer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  stopProducer();
});

console.log('Electron main process started');
console.log('Native addon available:', sharedTextureAddon ? 'yes' : 'no');
console.log('sharedTexture module available:', typeof sharedTexture !== 'undefined' ? 'yes' : 'no');
