# Zero-copy Shared Texture Demo

Electron 40 の `sharedTexture` API を利用し、外部 C++ プロセス（Metal / IOSurface）で生成したテクスチャを Electron main → renderer へゼロコピー転送するデモ。

## Architecture

```
┌─────────────────┐   mach_port_t   ┌──────────────────┐   sharedTexture   ┌──────────────────┐
│ Metal Producer  │────────────────▶│   Native Addon   │──────────────────▶│  Electron main   │
│   (C++ app)     │   + metadata    │    (NAPI c++)    │    VideoFrame     │                  │
└─────────────────┘                 └──────────────────┘                   └──────────────────┘
                                                                                   │
                                                                                   │ IPC invoke
                                                                                   ▼
                                                                           ┌──────────────────┐
                                                                           │    Renderer      │
                                                                           │  WebGPU/WebGL    │
                                                                           └──────────────────┘
```

## Components

- **cpp-texture-producer/**: Metal/IOSurface を使用してテクスチャを生成する C++ プロセス
- **native-addon/**: Mach port duplicate と IOSurface lookup を行う N-API アドオン
- **electron-app/**: Electron アプリケーション（main/renderer/preload）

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
├── cpp-texture-producer/     # Metal texture producer
│   ├── CMakeLists.txt
│   ├── include/
│   └── src/
├── native-addon/             # N-API addon
│   ├── CMakeLists.txt
│   ├── package.json
│   ├── lib/                  # TypeScript typings
│   └── src/
├── electron-app/             # Electron application
│   ├── package.json
│   └── src/
│       ├── main/
│       ├── renderer/
│       └── preload/
├── docs/                     # Documentation
└── scripts/                  # Build and run scripts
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
