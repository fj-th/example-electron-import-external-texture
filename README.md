# Zero-copy Shared Texture Demo

![macOS](https://img.shields.io/badge/platform-macOS_14+-blue)
![Electron](https://img.shields.io/badge/Electron-40+-47848F)
![License](https://img.shields.io/badge/license-MIT-green)

A demo that uses Electron 40's `sharedTexture` API to perform zero-copy texture transfer from an external C++ process (Metal/IOSurface) to Electron main -> renderer.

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

| Component | Location | Description |
|-----------|----------|-------------|
| **Texture Producer** | [`cpp-texture-producer/`](cpp-texture-producer/README.md) | C++ process that generates textures using Metal/IOSurface |
| **Native Addon** | [`native-addon/`](native-addon/README.md) | N-API addon for IOSurface import by global surface ID |
| **Electron App** | [`electron-app/`](electron-app/README.md) | Electron application (main/renderer/preload) |

## Requirements

| Requirement | Version |
|-------------|---------|
| macOS | 14+ (Sonoma) - Apple Silicon or Intel |
| Node.js | 20+ |
| Electron | 40+ |
| CMake | 3.20+ |
| Xcode CLI Tools | Latest (`xcode-select --install`) |

## Quick Start

### One-command build

```bash
./scripts/build_all.sh
```

### Step-by-step

#### 1. Build the texture producer

```bash
cd cpp-texture-producer
mkdir build && cd build
cmake ..
make
```

#### 2. Build the native addon

```bash
cd native-addon
npm install
```

#### 3. Run the Electron app

```bash
cd electron-app
npm install
npm start
```

#### 4. Start the full pipeline

```bash
./scripts/start_pipeline.sh
```

### Demo controls

Once the Electron window appears, use the right-hand controls to manage the demo:

- **Start/Stop Producer** launches or terminates the external Metal process.
- **Load Frame / Continuous Mode** pulls a single frame or streams continuously.
- **Resolution selector** offers 3840x2160 (4K) alongside 1080p/720p/480p for high-resolution IOSurface import tests.
- **Pattern / Target FPS** map directly to the producer CLI flags for quick experimentation.

## Testing

```bash
cd native-addon
npm test
```

Runs 8 tests across 6 suites using the Node.js built-in test runner (`node:test`).

## Project Structure

```
sharedTexture/
├── cpp-texture-producer/       # Metal-based texture producer (C++/Obj-C++)
│   ├── include/                #   Headers: metal_renderer.h, surface_producer.h, time_utils.h
│   └── src/                    #   Source: main.mm, metal_renderer.mm, surface_producer.mm
├── native-addon/               # N-API addon for IOSurface import
│   ├── lib/                    #   JS entry point + TypeScript declarations
│   ├── src/                    #   C++ source: addon.mm
│   └── test/                   #   Tests (node:test)
├── electron-app/               # Electron application
│   └── src/
│       ├── main/               #   main.js, producer-manager.js, texture-manager.js, ipc-handlers.js
│       ├── renderer/           #   renderer.js, index.html (WebGPU)
│       ├── preload/            #   preload.js (context bridge)
│       └── shared/             #   ipc-channels.js (shared constants)
├── docs/                       # Documentation
│   ├── architecture.md         #   Architecture with Mermaid diagrams
│   └── development.md          #   Development guide & troubleshooting
├── scripts/                    # Build and run scripts
│   ├── build_all.sh            #   Build all components
│   └── start_pipeline.sh       #   Start the full demo pipeline
└── LICENSE                     # MIT License
```

## Documentation

- [Architecture](docs/architecture.md) - Detailed architecture with Mermaid diagrams, data flow, and sequence diagrams
- [Development Guide](docs/development.md) - Prerequisites, build instructions, workflow tips, and troubleshooting

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `cmake: command not found` | `brew install cmake` |
| Xcode CLI tools missing | `xcode-select --install` |
| Native addon won't load in Electron | Rebuild: `cd native-addon && npm run rebuild` |
| "module compiled against different Node.js version" | `cd native-addon && npm run rebuild` or `npx electron-rebuild -w shared-texture-addon` |
| `sharedTexture` module not available | Requires Electron 40+. Check: `npx electron --version` |
| IOSurface lookup returns null | Ensure the producer is running and has emitted a `ready` message |

See [docs/development.md](docs/development.md) for detailed troubleshooting.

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

[MIT](LICENSE)
