const { contextBridge, ipcRenderer } = require('electron');
const { IPC_CHANNELS } = require('../shared/ipc-channels');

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
  startProducer: config => ipcRenderer.invoke(IPC_CHANNELS.START_PRODUCER, config),

  /**
   * Stop the texture producer process
   */
  stopProducer: () => ipcRenderer.invoke(IPC_CHANNELS.STOP_PRODUCER),

  /**
   * Request the current frame from the producer
   * @returns {Promise<{success: boolean, surface?: Object, error?: string}>}
   */
  requestFrame: () => ipcRenderer.invoke(IPC_CHANNELS.REQUEST_FRAME),

  /**
   * Send texture to renderer via sharedTexture API
   */
  sendTextureToRenderer: () => ipcRenderer.invoke(IPC_CHANNELS.SEND_TEXTURE_TO_RENDERER),

  /**
   * Get VideoFrame info from imported texture
   */
  getVideoFrame: () => ipcRenderer.invoke(IPC_CHANNELS.GET_VIDEO_FRAME),

  /**
   * Get surface information without full import
   * @returns {Promise<Object|null>}
   */
  getSurfaceInfo: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SURFACE_INFO),

  /**
   * Get current metrics
   * @returns {Promise<Object>}
   */
  getMetrics: () => ipcRenderer.invoke(IPC_CHANNELS.GET_METRICS),

  /**
   * Check if native addon is available
   * @returns {Promise<boolean>}
   */
  isAddonAvailable: () => ipcRenderer.invoke(IPC_CHANNELS.ADDON_AVAILABLE),

  /**
   * Check if Electron sharedTexture module is available
   * @returns {Promise<boolean>}
   */
  isSharedTextureAvailable: () => ipcRenderer.invoke(IPC_CHANNELS.SHARED_TEXTURE_AVAILABLE),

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
