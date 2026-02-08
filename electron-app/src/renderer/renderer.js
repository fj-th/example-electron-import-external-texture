/**
 * Renderer process - WebGPU texture display with Electron sharedTexture API
 */

// DOM Elements
const canvas = document.getElementById('canvas');
const startBtn = document.getElementById('startBtn');
const loadBtn = document.getElementById('loadBtn');
const continuousBtn = document.getElementById('continuousBtn');
const resolutionSelect = document.getElementById('resolution');
const patternSelect = document.getElementById('pattern');
const fpsInput = document.getElementById('fps');

// Status elements
const addonStatus = document.getElementById('addonStatus');
const producerStatus = document.getElementById('producerStatus');
const frameCount = document.getElementById('frameCount');
const renderFps = document.getElementById('renderFps');
const surfaceInfo = document.getElementById('surfaceInfo');

// State
let isProducerRunning = false;
let isContinuousMode = false;
let frameCounter = 0;
let lastFpsTime = performance.now();
let fpsFrameCount = 0;

// WebGPU state
let gpuDevice = null;
let gpuContext = null;
let gpuFormat = null;
let gpuPipeline = null;
let gpuSampler = null;

const FPS_UPDATE_INTERVAL_MS = 1000;
const METRICS_POLL_INTERVAL_MS = 500;

// WebGPU shader for fullscreen quad with external texture
const FULLSCREEN_QUAD_SHADER = `
  @group(0) @binding(0) var mySampler: sampler;
  @group(0) @binding(1) var myTexture: texture_external;

  struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) texCoord: vec2f,
  }

  @vertex
  fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
    var pos = array<vec2f, 6>(
      vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1),
      vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1)
    );
    var texCoord = array<vec2f, 6>(
      vec2f(0, 1), vec2f(1, 1), vec2f(0, 0),
      vec2f(0, 0), vec2f(1, 1), vec2f(1, 0)
    );
    var output: VertexOutput;
    output.position = vec4f(pos[vertexIndex], 0, 1);
    output.texCoord = texCoord[vertexIndex];
    return output;
  }

  @fragment
  fn fragmentMain(@location(0) texCoord: vec2f) -> @location(0) vec4f {
    return textureSampleBaseClampToEdge(myTexture, mySampler, texCoord);
  }
`;

// Current received texture data
let currentVideoFrame = null;

/**
 * Initialize WebGPU
 */
async function initWebGPU() {
  if (!navigator.gpu) {
    console.error('WebGPU not supported');
    return false;
  }

  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      throw new Error('No GPU adapter found');
    }

    gpuDevice = await adapter.requestDevice();
    gpuContext = canvas.getContext('webgpu');

    gpuFormat = navigator.gpu.getPreferredCanvasFormat();
    gpuContext.configure({
      device: gpuDevice,
      format: gpuFormat,
      alphaMode: 'premultiplied',
    });

    const shaderModule = gpuDevice.createShaderModule({
      code: FULLSCREEN_QUAD_SHADER,
    });

    gpuPipeline = gpuDevice.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shaderModule,
        entryPoint: 'vertexMain',
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{ format: gpuFormat }],
      },
    });

    gpuSampler = gpuDevice.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    console.log('WebGPU initialized, format:', gpuFormat);
    return true;
  } catch (e) {
    console.error('WebGPU init failed:', e);
    return false;
  }
}

/**
 * Check addon and sharedTexture availability
 */
async function checkAvailability() {
  try {
    const addonAvailable = await window.sharedTexture.isAddonAvailable();
    const stAvailable = await window.sharedTexture.isSharedTextureAvailable();

    if (addonAvailable && stAvailable) {
      addonStatus.textContent = 'Ready';
      addonStatus.classList.add('success');
    } else if (addonAvailable) {
      addonStatus.textContent = 'Addon only';
      addonStatus.classList.add('success');
    } else {
      addonStatus.textContent = 'Not loaded';
      addonStatus.classList.add('error');
    }
    return addonAvailable;
  } catch (e) {
    addonStatus.textContent = 'Error';
    addonStatus.classList.add('error');
    return false;
  }
}

/**
 * Set up the shared texture receiver
 */
function setupTextureReceiver() {
  const receiverSet = window.sharedTexture.setReceiver((data, metadata) => {
    console.log('Received shared texture:', data, metadata);

    // ReceivedSharedTextureData wraps the actual imported texture under
    // `importedSharedTexture`. Fall back to the object itself for safety.
    const importedTexture = data?.importedSharedTexture ?? data;
    if (!importedTexture || typeof importedTexture.getVideoFrame !== 'function') {
      console.warn('Shared texture payload missing getVideoFrame');
      return;
    }

    if (currentVideoFrame) {
      currentVideoFrame.close();
    }
    currentVideoFrame = importedTexture.getVideoFrame();
    renderVideoFrame(currentVideoFrame);

    // Hide placeholder when WebGPU rendering
    const placeholderCanvas = document.getElementById('placeholderCanvas');
    if (placeholderCanvas) {
      placeholderCanvas.style.display = 'none';
    }
  });

  if (receiverSet) {
    console.log('Shared texture receiver set up successfully');
  } else {
    console.log('Could not set up shared texture receiver');
  }
}

/**
 * Render a VideoFrame using WebGPU
 */
async function renderVideoFrame(videoFrame) {
  if (!gpuDevice || !gpuContext || !videoFrame || !gpuPipeline) {
    return;
  }

  try {
    const externalTexture = gpuDevice.importExternalTexture({
      source: videoFrame,
    });

    const bindGroup = gpuDevice.createBindGroup({
      layout: gpuPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: gpuSampler },
        { binding: 1, resource: externalTexture },
      ],
    });

    const commandEncoder = gpuDevice.createCommandEncoder();
    const textureView = gpuContext.getCurrentTexture().createView();

    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: textureView,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });

    renderPass.setPipeline(gpuPipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(6);
    renderPass.end();

    gpuDevice.queue.submit([commandEncoder.finish()]);

    frameCounter++;
    fpsFrameCount++;
    updateFps();
  } catch (e) {
    console.error('WebGPU render error:', e);
    renderPlaceholder({ width: videoFrame.codedWidth, height: videoFrame.codedHeight });
  }
}

/**
 * Update FPS display
 */
function updateFps() {
  const now = performance.now();
  const elapsed = now - lastFpsTime;
  if (elapsed >= FPS_UPDATE_INTERVAL_MS) {
    const fps = (fpsFrameCount * 1000) / elapsed;
    renderFps.textContent = fps.toFixed(1);
    fpsFrameCount = 0;
    lastFpsTime = now;
  }
}

/**
 * Update metrics display
 */
async function updateMetrics() {
  try {
    const metrics = await window.sharedTexture.getMetrics();
    frameCount.textContent = metrics.framesReceived;
    producerStatus.textContent = metrics.producerRunning ? 'Running' : 'Stopped';
    producerStatus.classList.toggle('success', metrics.producerRunning);

    if (metrics.hasSurface) {
      const info = await window.sharedTexture.getSurfaceInfo();
      if (info) {
        surfaceInfo.textContent = `${info.width}x${info.height}`;
      }
    }
  } catch (e) {
    console.error('Failed to update metrics:', e);
  }
}

/**
 * Render a frame - request from main and display
 */
async function renderFrame() {
  try {
    // Request frame import in main process
    const result = await window.sharedTexture.requestFrame();

    if (!result.success) {
      console.error('Failed to get frame:', result.error);
      return;
    }

    // If we have VideoFrame support via sharedTexture, request it
    const vfResult = await window.sharedTexture.getVideoFrame();
    if (vfResult.success && vfResult.hasVideoFrame) {
      console.log('VideoFrame available:', vfResult.width, 'x', vfResult.height);
    }

    // Try to send texture to renderer via sharedTexture API
    const sendResult = await window.sharedTexture.sendTextureToRenderer();
    if (!sendResult.success) {
      // Fall back to placeholder rendering
      renderPlaceholder(result.surface);
    }

    frameCounter++;
    fpsFrameCount++;
    updateFps();
  } catch (e) {
    console.error('Render error:', e);
  }
}

/**
 * Render a placeholder pattern (fallback when sharedTexture not available)
 */
function renderPlaceholder(surface) {
  const placeholderCanvas = document.getElementById('placeholderCanvas');
  const ctx = placeholderCanvas.getContext('2d');
  if (!ctx) return;

  // Show placeholder canvas
  placeholderCanvas.style.display = 'block';

  const w = placeholderCanvas.width;
  const h = placeholderCanvas.height;

  // Clear
  ctx.fillStyle = '#0f0f23';
  ctx.fillRect(0, 0, w, h);

  // Draw info
  ctx.fillStyle = '#00d9ff';
  ctx.font = '24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `Shared Texture: ${surface ? `${surface.width}x${surface.height}` : 'Waiting...'}`,
    w / 2,
    h / 2 - 20
  );
  ctx.fillText(`Frame: ${frameCounter}`, w / 2, h / 2 + 20);

  if (surface && surface.textureId) {
    ctx.fillText(`Texture ID: ${surface.textureId}`, w / 2, h / 2 + 60);
  }

  // Draw animated indicator
  const t = (Date.now() / 1000) % (Math.PI * 2);
  const x = w / 2 + Math.cos(t) * 100;
  const y = h / 2 + 100 + Math.sin(t) * 30;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Start/stop producer
 */
async function toggleProducer() {
  if (isProducerRunning) {
    await window.sharedTexture.stopProducer();
    isProducerRunning = false;
    startBtn.textContent = 'Start Producer';
    loadBtn.disabled = true;
    continuousBtn.disabled = true;
    producerStatus.textContent = 'Stopped';
    producerStatus.classList.remove('success');
  } else {
    const [width, height] = resolutionSelect.value.split('x').map(Number);
    const config = {
      width,
      height,
      fps: parseInt(fpsInput.value, 10),
      pattern: patternSelect.value,
    };

    const result = await window.sharedTexture.startProducer(config);
    if (result.success) {
      isProducerRunning = true;
      startBtn.textContent = 'Stop Producer';
      loadBtn.disabled = false;
      continuousBtn.disabled = false;
      producerStatus.textContent = 'Running';
      producerStatus.classList.add('success');
    } else {
      alert('Failed to start producer: ' + result.error);
    }
  }
}

/**
 * Toggle continuous mode
 */
function toggleContinuousMode() {
  isContinuousMode = !isContinuousMode;
  continuousBtn.classList.toggle('active', isContinuousMode);
  continuousBtn.textContent = isContinuousMode ? 'Stop Continuous' : 'Continuous Mode';

  if (isContinuousMode) {
    continuousRender();
  }
}

/**
 * Continuous rendering loop
 */
function continuousRender() {
  if (!isContinuousMode || !isProducerRunning) {
    return;
  }

  renderFrame().then(() => {
    requestAnimationFrame(continuousRender);
  }).catch(e => {
    console.error('Continuous render error:', e);
    isContinuousMode = false;
    continuousBtn.classList.remove('active');
    continuousBtn.textContent = 'Continuous Mode';
  });
}

/**
 * Clean up WebGPU resources
 */
function dispose() {
  isContinuousMode = false;
  if (currentVideoFrame) {
    currentVideoFrame.close();
    currentVideoFrame = null;
  }
  gpuPipeline = null;
  gpuSampler = null;
  gpuDevice = null;
  gpuContext = null;
}

window.addEventListener('beforeunload', dispose);

// Event handlers
startBtn.addEventListener('click', toggleProducer);
loadBtn.addEventListener('click', () => renderFrame());
continuousBtn.addEventListener('click', toggleContinuousMode);

// Initialize
async function init() {
  console.log('Renderer initializing...');

  await checkAvailability();
  await initWebGPU();
  setupTextureReceiver();

  // Update metrics periodically
  setInterval(updateMetrics, METRICS_POLL_INTERVAL_MS);

  console.log('Renderer ready');
}

init();
