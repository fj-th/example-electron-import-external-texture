'use strict';

const { IPC_CHANNELS } = require('../shared/ipc-channels');

const VALID_PATTERNS = ['gradient', 'checker', 'bars'];

function validateConfig(config) {
  if (config.width != null && (config.width < 1 || config.width > 7680)) {
    throw new Error('Width must be between 1 and 7680');
  }
  if (config.height != null && (config.height < 1 || config.height > 4320)) {
    throw new Error('Height must be between 1 and 4320');
  }
  if (config.fps != null && (config.fps < 1 || config.fps > 240)) {
    throw new Error('FPS must be between 1 and 240');
  }
  if (config.pattern != null && !VALID_PATTERNS.includes(config.pattern)) {
    throw new Error(`Pattern must be one of: ${VALID_PATTERNS.join(', ')}`);
  }
}

function registerHandlers(ipcMain, producerManager, textureManager, getMainWindow, sharedTextureAddon) {
  ipcMain.handle(IPC_CHANNELS.START_PRODUCER, async (_event, config) => {
    try {
      if (config) {
        validateConfig(config);
      }
      if (producerManager.isRunning()) {
        producerManager.stop();
        textureManager.releaseTexture();
      }
      producerManager.start(config);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.STOP_PRODUCER, async () => {
    producerManager.stop();
    textureManager.releaseTexture();
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.REQUEST_FRAME, async () => {
    try {
      const surface = await textureManager.importSurface(producerManager.getSurfaceId());
      return {
        success: true,
        surface,
        metrics: producerManager.getMetrics(),
      };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.SEND_TEXTURE_TO_RENDERER, async () => {
    try {
      await textureManager.sendToRenderer(getMainWindow(), producerManager.getMetrics());
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.GET_VIDEO_FRAME, async () => {
    try {
      const importedTexture = textureManager.getImportedTexture();
      if (!importedTexture) {
        throw new Error('No imported texture available');
      }
      const videoFrame = importedTexture.getVideoFrame();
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

  ipcMain.handle(IPC_CHANNELS.GET_SURFACE_INFO, async () => {
    if (!sharedTextureAddon || !producerManager.getSurfaceId()) {
      return null;
    }
    return sharedTextureAddon.getSurfaceInfoById(producerManager.getSurfaceId());
  });

  ipcMain.handle(IPC_CHANNELS.GET_METRICS, async () => {
    return {
      ...producerManager.getMetrics(),
      producerRunning: producerManager.isRunning(),
      hasSurface: textureManager.hasSurface(),
      hasImportedTexture: textureManager.hasImportedTexture(),
    };
  });

  ipcMain.handle(IPC_CHANNELS.ADDON_AVAILABLE, async () => {
    return sharedTextureAddon ? sharedTextureAddon.isAvailable() : false;
  });

  ipcMain.handle(IPC_CHANNELS.SHARED_TEXTURE_AVAILABLE, async () => {
    return typeof require('electron').sharedTexture !== 'undefined';
  });
}

module.exports = { registerHandlers };
