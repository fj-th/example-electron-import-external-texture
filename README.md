# Zero-copy Shared Texture Demo

A demo that uses Electron 40's `sharedTexture` API to perform zero-copy texture transfer from an external C++ process (Metal/IOSurface) to Electron main → renderer.

## Architecture

```mermaid
flowchart LR
    subgraph Producer["Metal Producer<br/>(C++ app)"]
    end
    subgraph Addon["Native Addon<br/>(NAPI C++)"]
    end
    subgraph Main["Electron main"]
    end
    subgraph Renderer["Renderer<br/>(WebGPU/WebGL)"]
    end

    Producer -->|"mach_port_t<br/>+ metadata"| Addon
    Addon -->|"sharedTexture<br/>VideoFrame"| Main
    Main -->|"IPC invoke"| Renderer
```

## Components

- **cpp-texture-producer/**: C++ process that generates textures using Metal/IOSurface
- **native-addon/**: N-API addon for Mach port duplication and IOSurface lookup
- **electron-app/**: Electron application (main/renderer/preload)

## Requirements

- macOS 14+ (Apple Silicon)
- Node.js 20+
- Electron 40+
- CMake 3.20+
- Xcode Command Line Tools

## Quick Start

### 1. Build the texture producer

```bash
cd cpp-texture-producer
mkdir build && cd build
cmake ..
make
```

### 2. Build the native addon

```bash
cd native-addon
npm install
```

### 3. Run the Electron app

```bash
cd electron-app
npm install
npm start
```

### 4. Start the full pipeline

```bash
./scripts/start_pipeline.sh
```

### Demo controls

Once the Electron window appears, use the right-hand controls to manage the demo:

- **Start/Stop Producer** launches or terminates the external Metal process.
- **Load Frame / Continuous Mode** pulls a single frame or streams continuously.
- **Resolution selector** offers 3840×2160 (4K) alongside 1080p/720p/480p for high-resolution IOSurface import tests.
- **Pattern / Target FPS** map directly to the producer CLI flags for quick experimentation.

## Project Structure

```
sharedTexture/
├── cpp-texture-producer/
│   ├── include/
│   └── src/
├── native-addon/
│   ├── lib/
│   └── src/
├── electron-app/
│   └── src/
│       ├── main/
│       ├── renderer/
│       └── preload/
├── docs/
└── scripts/
```

## Electron 40 sharedTexture API

This project uses Electron 40's new `sharedTexture` module for zero-copy texture sharing:

- [SharedTextureImported Object](https://www.electronjs.org/docs/latest/api/structures/shared-texture-imported) - Imported texture handle with `getVideoFrame()` and `release()`
- [OffscreenSharedTexture Object](https://www.electronjs.org/docs/latest/api/structures/offscreen-shared-texture) - Texture info and handle from offscreen rendering
- [SharedTextureHandle](https://www.electronjs.org/docs/latest/api/structures/shared-texture-handle) - Platform-specific handles (ioSurface on macOS)
- [sharedTexture Module](https://www.electronjs.org/docs/latest/api/shared-texture) - Main API for importing and sending textures

### Key APIs Used

```javascript
// Main process - import external texture
const { sharedTexture } = require('electron');
const imported = sharedTexture.importSharedTexture({
  textureInfo: {
    pixelFormat: 'bgra',
    codedSize: { width, height },
    handle: { ioSurface: buffer }  // macOS
  }
});

// Send to renderer
await sharedTexture.sendSharedTexture({ frame, importedSharedTexture }, metadata);

// Renderer - receive texture
sharedTexture.setSharedTextureReceiver((data, metadata) => {
  const videoFrame = data.getVideoFrame();
  // Use with WebGPU importExternalTexture
});
```

## Known Limitations

- macOS only (Windows D3D11 / Linux dma-buf support available but not implemented)
- Requires Electron 40+ with sharedTexture API
- Sandbox restrictions may require entitlements
- IOSurface global visibility is deprecated but required for cross-process sharing

## License

MIT
