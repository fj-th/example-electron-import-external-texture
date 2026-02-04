/**
 * Shared Texture Native Addon
 *
 * JavaScript wrapper for the native N-API module.
 */

const path = require('path');

let addon;

try {
  // Try to load the compiled native addon
  addon = require('../build/Release/shared_texture_addon.node');
} catch (e) {
  try {
    // Fallback to Debug build
    addon = require('../build/Debug/shared_texture_addon.node');
  } catch (e2) {
    console.error('Failed to load shared_texture_addon native module');
    console.error('Make sure to run: npm run build');
    throw new Error('Native addon not found. Run npm install to build.');
  }
}

module.exports = {
  importSharedSurfaceById: addon.importSharedSurfaceById,
  getSurfaceInfoById: addon.getSurfaceInfoById,
  getIOSurfaceBuffer: addon.getIOSurfaceBuffer,
  isAvailable: addon.isAvailable,
  getVersion: addon.getVersion,
};
