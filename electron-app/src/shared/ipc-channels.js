'use strict';

const IPC_CHANNELS = Object.freeze({
  START_PRODUCER: 'start-producer',
  STOP_PRODUCER: 'stop-producer',
  REQUEST_FRAME: 'request-frame',
  SEND_TEXTURE_TO_RENDERER: 'send-texture-to-renderer',
  GET_VIDEO_FRAME: 'get-video-frame',
  GET_SURFACE_INFO: 'get-surface-info',
  GET_METRICS: 'get-metrics',
  ADDON_AVAILABLE: 'addon-available',
  SHARED_TEXTURE_AVAILABLE: 'shared-texture-available',
});

module.exports = { IPC_CHANNELS };
