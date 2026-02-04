# Architecture Document

## Overview

This project implements zero-copy texture sharing between an external C++ process and Electron renderer on macOS by combining IOSurface with Electron 40+’s `sharedTexture` API. The producer gives each frame a global IOSurface ID; Electron looks up the surface locally using that ID and passes the resulting handle into the sharedTexture import/send pipeline.

## Components

### 1. Texture Producer (C++)

Located in `cpp-texture-producer/`

**Responsibilities:**
- Create IOSurface with global visibility
- Render patterns using Metal
- Emit IOSurface ID and metadata via stdout

**Key Classes:**
- `SurfaceProducer`: Manages IOSurface lifecycle
- `MetalRenderer`: GPU rendering with Metal

**Data Flow:**
```
Metal GPU → IOSurface → stdout (JSON metadata includes surfaceId)
```

### 2. Native Addon (N-API)

Located in `native-addon/`

**Responsibilities:**
- Import IOSurface via global surface ID
- Provide JavaScript bindings
- Manage resource lifecycle and pointer lifetimes

**Key Classes:**
- `SharedTextureHandle`: Wraps IOSurface with ref counting
- `SurfaceImporter`: IOSurface lookup helpers

**API:**
```javascript
importSharedSurfaceById(surfaceId) → SharedTextureHandle
getSurfaceInfoById(surfaceId) → SurfaceInfo | null
getIOSurfaceBuffer(surfaceId) → Buffer  // pass to sharedTexture.importSharedTexture
```

### 3. Electron Main Process

Located in `electron-app/src/main/`

**Responsibilities:**
- Spawn and manage producer process
- Parse producer stdout for metadata
- Handle IPC from renderer
- Import shared surfaces

**IPC Handlers:**
- `start-producer`: Start the texture producer
- `stop-producer`: Stop the producer
- `request-frame`: Get current frame
- `get-surface-info`: Get surface metadata
- `get-metrics`: Get frame statistics

### 4. Electron Renderer

Located in `electron-app/src/renderer/`

**Responsibilities:**
- Display shared texture via WebGPU
- Provide UI controls
- Show metrics and status

**UI Features:**
- Resolution/pattern/FPS controls
- Load single frame button
- Continuous mode toggle
- Real-time metrics display

## Data Flow

```
┌──────────────────┐
│ Texture Producer │
│    (C++ app)     │
└────────┬─────────┘
         │ stdout: JSON { surfaceId, width, height, ... }
         ▼
┌──────────────────┐
│  Electron Main   │◄────── IPC ──────┐
│    Process       │                   │
└────────┬─────────┘                   │
         │ Native Addon                │
         │ importSharedSurfaceById()   │
         ▼                             │
┌──────────────────┐           ┌───────┴──────┐
│   IOSurface      │           │   Renderer   │
│ (shared memory)  │──────────▶│   WebGPU     │
└──────────────────┘           └──────────────┘
```

## Memory Model

- IOSurface is allocated in GPU-accessible shared memory
- Global IOSurface IDs allow cross-process lookup without handle duplication
- No pixel buffer copies between processes
- Reference counting ensures proper cleanup

## Security Considerations

- IOSurface global visibility is required for this demo and should only be used in trusted environments
- Sandbox restrictions may require entitlements for IOSurface access
- Context isolation is maintained in the renderer via preload/IPC boundaries

## Future Extensions

### Multiple Surfaces
- Double/triple buffering for tear prevention
- Surface pool management
- Synchronization primitives

### Platform Extensions
- **Windows:** replace IOSurface with D3D11 shared textures (e.g., call `IDXGIResource1::CreateSharedHandle` on an `ID3D11Texture2D`). Because the texture producer lives in a separate process, the NT handle obtained from DXGI must be duplicated (via `DuplicateHandle`) into the Electron process before it can call `ID3D11Device::OpenSharedResource`. The native addon would therefore move shared handles over IPC instead of passing a global ID.
- **Linux:** adopt dma-buf/GBM handles. dma-buf file descriptors are per-process, so every fd must be exported over IPC (typically using `sendmsg`/`SCM_RIGHTS`) to duplicate the reference inside the Electron process before importing it (EGL EXT_image_dma_buf_import or Vulkan fd import). The addon would need to marshal these fds into Electron’s `sharedTexture` handle format.
