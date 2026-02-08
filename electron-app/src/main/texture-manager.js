'use strict';

class TextureManager {
  constructor(sharedTextureAddon, sharedTextureModule) {
    this.addon = sharedTextureAddon;
    this.sharedTexture = sharedTextureModule;
    this.currentSurfaceHandle = null;
    this.currentImportedTexture = null;
  }

  async importSurface(surfaceId) {
    if (!this.addon) {
      throw new Error('Native addon not available');
    }
    if (!surfaceId) {
      throw new Error('No active surface ID from producer');
    }

    this.releaseTexture();

    this.currentSurfaceHandle = this.addon.importSharedSurfaceById(surfaceId);

    if (!this.currentSurfaceHandle || !this.currentSurfaceHandle.isValid) {
      throw new Error('Failed to import surface from ID: ' + surfaceId);
    }

    console.log('Imported surface:', this.currentSurfaceHandle.width, 'x', this.currentSurfaceHandle.height);

    const ioSurfaceBuffer = this.addon.getIOSurfaceBuffer
      ? this.addon.getIOSurfaceBuffer(surfaceId)
      : null;

    if (this.sharedTexture && ioSurfaceBuffer) {
      try {
        this.currentImportedTexture = this.sharedTexture.importSharedTexture({
          textureInfo: {
            pixelFormat: 'bgra',
            codedSize: {
              width: this.currentSurfaceHandle.width,
              height: this.currentSurfaceHandle.height,
            },
            handle: {
              ioSurface: ioSurfaceBuffer,
            },
          },
          allReferencesReleased: () => {
            console.log('All texture references released');
          },
        });
        console.log('Imported texture via sharedTexture module:', this.currentImportedTexture.textureId);
      } catch (e) {
        console.error('Failed to import via sharedTexture module:', e.message);
      }
    }

    return {
      width: this.currentSurfaceHandle.width,
      height: this.currentSurfaceHandle.height,
      pixelFormat: this.currentSurfaceHandle.pixelFormat,
      isValid: this.currentSurfaceHandle.isValid,
      textureId: this.currentImportedTexture?.textureId || null,
    };
  }

  releaseTexture() {
    try {
      if (this.currentImportedTexture) {
        this.currentImportedTexture.release();
        this.currentImportedTexture = null;
      }
    } catch (e) {
      console.error('Error releasing imported texture:', e);
      this.currentImportedTexture = null;
    }

    try {
      if (this.currentSurfaceHandle) {
        this.currentSurfaceHandle.release();
        this.currentSurfaceHandle = null;
      }
    } catch (e) {
      console.error('Error releasing surface handle:', e);
      this.currentSurfaceHandle = null;
    }
  }

  async sendToRenderer(mainWindow, frameMetrics) {
    if (!this.currentImportedTexture || !mainWindow) {
      throw new Error('No texture or window available');
    }

    const webContents = mainWindow.webContents;
    const frame = webContents.mainFrame;

    await this.sharedTexture.sendSharedTexture(
      {
        frame,
        importedSharedTexture: this.currentImportedTexture,
      },
      {
        width: this.currentSurfaceHandle.width,
        height: this.currentSurfaceHandle.height,
        timestamp: frameMetrics.lastTimestamp,
      }
    );
  }

  hasImportedTexture() {
    return this.currentImportedTexture !== null;
  }

  hasSurface() {
    return this.currentSurfaceHandle !== null && this.currentSurfaceHandle.isValid;
  }

  getImportedTexture() {
    return this.currentImportedTexture;
  }
}

module.exports = { TextureManager };
