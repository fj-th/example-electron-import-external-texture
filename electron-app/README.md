# Electron App

The Electron application that ties together the texture producer and native addon, providing a WebGPU-based renderer with UI controls for the zero-copy shared texture demo.

## Setup

**Prerequisites:**
- Node.js 20+
- Electron 40+
- The native addon must be built first (`cd ../native-addon && npm install`)

```bash
npm install
npm start
```

To open DevTools on launch, set the environment variable:

```bash
NODE_ENV=development npm start
```

## Architecture

The main process is split into focused modules:

```
src/main/
├── main.js              # App entry point, window creation
├── producer-manager.js  # Spawns/manages the C++ producer process
├── texture-manager.js   # Imports IOSurfaces, sends via sharedTexture API
└── ipc-handlers.js      # Registers all IPC handlers
src/shared/
└── ipc-channels.js      # Shared IPC channel name constants
src/preload/
└── preload.js           # Context bridge (window.sharedTexture.*)
src/renderer/
├── index.html           # UI layout
└── renderer.js          # WebGPU rendering + UI logic
```

### Main Process Modules

**`ProducerManager`** - Spawns the C++ texture producer as a child process, parses JSON messages from its stdout, and tracks frame metrics.

**`TextureManager`** - Uses the native addon to import IOSurfaces by global ID, creates Electron `importSharedTexture` objects, and sends frames to the renderer via `sharedTexture.sendSharedTexture()`.

**`ipc-handlers.js`** - Registers all `ipcMain.handle()` callbacks. Validates producer configuration (width 1-7680, height 1-4320, FPS 1-240, pattern in `gradient`/`checker`/`bars`).

## IPC Channels

All channel names are defined in `src/shared/ipc-channels.js` and shared between main and preload.

| Channel | Direction | Description |
|---------|-----------|-------------|
| `start-producer` | Renderer -> Main | Start the texture producer with config |
| `stop-producer` | Renderer -> Main | Stop the producer and release textures |
| `request-frame` | Renderer -> Main | Import current frame from producer |
| `send-texture-to-renderer` | Renderer -> Main | Send imported texture via sharedTexture API |
| `get-video-frame` | Renderer -> Main | Get VideoFrame info from imported texture |
| `get-surface-info` | Renderer -> Main | Get IOSurface metadata |
| `get-metrics` | Renderer -> Main | Get frame statistics and status |
| `addon-available` | Renderer -> Main | Check if native addon is loaded |
| `shared-texture-available` | Renderer -> Main | Check if Electron sharedTexture module exists |

## Preload API

The preload script exposes a safe API to the renderer via `contextBridge`:

```javascript
window.sharedTexture.startProducer(config)          // Start producer
window.sharedTexture.stopProducer()                  // Stop producer
window.sharedTexture.requestFrame()                  // Import current frame
window.sharedTexture.sendTextureToRenderer()         // Send via sharedTexture
window.sharedTexture.getVideoFrame()                 // Get VideoFrame info
window.sharedTexture.getSurfaceInfo()                // Get surface metadata
window.sharedTexture.getMetrics()                    // Get frame statistics
window.sharedTexture.isAddonAvailable()              // Check addon status
window.sharedTexture.isSharedTextureAvailable()      // Check sharedTexture module
window.sharedTexture.setReceiver(callback)           // Set texture receiver
```

The `setReceiver(callback)` method wraps `sharedTexture.setSharedTextureReceiver()` and calls `callback(data, metadata)` when a texture arrives. The callback receives the imported texture data (with `getVideoFrame()`) and metadata.

## WebGPU Rendering Pipeline

The renderer uses WebGPU to display received textures with zero-copy:

1. **Initialization** - Creates GPU device, configures canvas context, compiles the fullscreen quad shader, and creates pipeline + sampler once
2. **Texture reception** - `setSharedTextureReceiver` callback extracts a `VideoFrame` via `data.getVideoFrame()`
3. **Rendering** - Each frame: `importExternalTexture(videoFrame)` -> bind group -> render pass -> draw 6 vertices (fullscreen quad)
4. **Fallback** - If sharedTexture is unavailable, a Canvas 2D placeholder shows surface info and an animated indicator

The WGSL shader uses `texture_external` and `textureSampleBaseClampToEdge` to sample the external texture.

## UI Controls

| Control | Description |
|---------|-------------|
| **Start/Stop Producer** | Launch or terminate the C++ texture producer |
| **Load Frame** | Pull a single frame from the producer |
| **Continuous Mode** | Stream frames continuously via `requestAnimationFrame` |
| **Resolution** | Select 480p, 720p, 1080p, or 3840x2160 (4K) |
| **Pattern** | Choose gradient, checker, or bars |
| **Target FPS** | Set the producer's frame rate |

## Configuration

### BrowserWindow Settings

```javascript
{
  width: 1280,
  height: 720,
  webPreferences: {
    preload: 'preload.js',
    contextIsolation: true,    // Required for security
    nodeIntegration: false,    // Disabled for security
    sandbox: false,            // Required for sharedTexture access
  }
}
```

### Security Model

- **Context isolation** is enabled - the renderer cannot access Node.js APIs directly
- **Node integration** is disabled - all main process access goes through the preload bridge
- **Sandbox** is disabled because the `sharedTexture` module requires direct Electron API access from the preload script
