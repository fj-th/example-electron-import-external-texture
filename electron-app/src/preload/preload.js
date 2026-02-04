const { contextBridge, ipcRenderer } = require('electron');

// Try to import sharedTexture for the receiver
let sharedTextureModule = null;
try {
  const electron = require('electron');
  sharedTextureModule = electron.sharedTexture;
} catch (e) {
  console.log('sharedTexture module not available in preload');
}

/**
 * Expose safe APIs to the renderer via context bridge
 */
contextBridge.exposeInMainWorld('sharedTexture', {
  /**
   * Start the texture producer process
   * @param {Object} config - Producer configuration
   * @param {number} config.width - Surface width
   * @param {number} config.height - Surface height
   * @param {number} config.fps - Target frame rate
   * @param {string} config.pattern - Pattern type (gradient, checker, bars)
   */
  startProducer: config => ipcRenderer.invoke('start-producer', config),

  /**
   * Stop the texture producer process
   */
  stopProducer: () => ipcRenderer.invoke('stop-producer'),

  /**
   * Request the current frame from the producer
   * @returns {Promise<{success: boolean, surface?: Object, error?: string}>}
   */
  requestFrame: () => ipcRenderer.invoke('request-frame'),

  /**
   * Send texture to renderer via sharedTexture API
   */
  sendTextureToRenderer: () => ipcRenderer.invoke('send-texture-to-renderer'),

  /**
   * Get VideoFrame info from imported texture
   */
  getVideoFrame: () => ipcRenderer.invoke('get-video-frame'),

  /**
   * Get surface information without full import
   * @returns {Promise<Object|null>}
   */
  getSurfaceInfo: () => ipcRenderer.invoke('get-surface-info'),

  /**
   * Get current metrics
   * @returns {Promise<Object>}
   */
  getMetrics: () => ipcRenderer.invoke('get-metrics'),

  /**
   * Check if native addon is available
   * @returns {Promise<boolean>}
   */
  isAddonAvailable: () => ipcRenderer.invoke('addon-available'),

  /**
   * Check if Electron sharedTexture module is available
   * @returns {Promise<boolean>}
   */
  isSharedTextureAvailable: () => ipcRenderer.invoke('shared-texture-available'),

  /**
   * Set the shared texture receiver callback
   * @param {Function} callback - Called when a texture is received
   */
  setReceiver: callback => {
    if (sharedTextureModule && sharedTextureModule.setSharedTextureReceiver) {
      sharedTextureModule.setSharedTextureReceiver((data, metadata) => {
        callback(data, metadata);
      });
      return true;
    }
    return false;
  },
});

console.log('Preload script loaded');
console.log('sharedTexture module in preload:', sharedTextureModule ? 'available' : 'not available');
