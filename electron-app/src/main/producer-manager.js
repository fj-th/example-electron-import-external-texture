'use strict';

const path = require('path');
const { spawn } = require('child_process');

class ProducerManager {
  constructor() {
    this.producerProcess = null;
    this.currentSurfaceId = null;
    this.frameMetrics = {
      framesReceived: 0,
      framesDropped: 0,
      lastTimestamp: 0,
    };
  }

  start(config = {}) {
    const producerPath = path.join(__dirname, '../../../cpp-texture-producer/build/texture-producer');

    const args = [];
    if (config.width) args.push('-w', String(config.width));
    if (config.height) args.push('-h', String(config.height));
    if (config.fps) args.push('-f', String(config.fps));
    if (config.pattern) args.push('-p', config.pattern);

    console.log('Starting producer:', producerPath, args.join(' '));

    this.producerProcess = spawn(producerPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let buffer = '';
    this.producerProcess.stdout.on('data', data => {
      buffer += data.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (line.trim()) {
          try {
            const msg = JSON.parse(line);
            this._handleMessage(msg);
          } catch (e) {
            console.error('Failed to parse producer message:', line);
          }
        }
      }
    });

    this.producerProcess.stderr.on('data', data => {
      console.log('[Producer]', data.toString().trim());
    });

    this.producerProcess.on('exit', (code, signal) => {
      console.log(`Producer exited with code ${code}, signal ${signal}`);
      this.producerProcess = null;
    });

    this.producerProcess.on('error', err => {
      console.error('Producer error:', err);
    });
  }

  stop() {
    if (this.producerProcess) {
      this.producerProcess.kill('SIGTERM');
      this.producerProcess = null;
    }
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'ready':
        console.log('Producer ready:', msg);
        this.currentSurfaceId = msg.surfaceId;
        break;
      case 'frame':
        this.frameMetrics.framesReceived++;
        this.frameMetrics.lastTimestamp = msg.timestamp;
        this.currentSurfaceId = msg.surfaceId;
        break;
      case 'shutdown':
        console.log('Producer shutdown, total frames:', msg.totalFrames);
        break;
    }
  }

  getSurfaceId() {
    return this.currentSurfaceId;
  }

  getMetrics() {
    return { ...this.frameMetrics };
  }

  isRunning() {
    return this.producerProcess !== null;
  }
}

module.exports = { ProducerManager };
