# Architecture Document

## Overview

This project implements zero-copy texture sharing between an external C++ process and Electron renderer on macOS by combining IOSurface with Electron 40+'s `sharedTexture` API. The producer gives each frame a global IOSurface ID; Electron looks up the surface locally using that ID and passes the resulting handle into the sharedTexture import/send pipeline.

```mermaid
flowchart LR
    Producer["Texture Producer (Metal/C++)"]
    NativeAddon["Native Addon (N-API)"]
    Main["Electron Main Process"]
    Renderer["Electron Renderer"]

    Producer -- "surfaceId + metadata" --> Main
    Main -- "lookup via NativeAddon" --> NativeAddon
    NativeAddon -- "IOSurfaceRef Buffer" --> Main
    Main -- "sharedTexture.sendSharedTexture" --> Renderer
```

## Components

### 1. Texture Producer (C++)

Located in `cpp-texture-producer/`

**Responsibilities:**

- Create IOSurface with global visibility
- Render patterns using Metal
- Emit IOSurface ID and metadata via stdout

**Class Diagram:**

```mermaid
classDiagram
    class SurfaceProducer {
        -IOSurfaceRef surface
        -SurfaceConfig config
        +initialize() bool
        +getSurface() IOSurfaceRef
        +getMachPort() mach_port_t
        +getMetalTexture() MTLTexture
        +emitMetadata() void
    }

    class MetalRenderer {
        -MTLDevice device
        -MTLCommandQueue commandQueue
        -PatternType currentPattern
        +initialize() bool
        +setRenderTarget(texture) void
        +renderPattern(type) void
        +waitForCompletion() void
    }

    class SurfaceConfig {
        +width: uint32_t
        +height: uint32_t
        +pixelFormat: OSType
        +globalVisibility: bool
    }

    class FrameMetadata {
        +machPort: mach_port_t
        +surfaceId: uint32_t
        +width: uint32_t
        +height: uint32_t
        +timestamp: double
        +frameNumber: uint64_t
    }

    SurfaceProducer --> SurfaceConfig
    SurfaceProducer --> FrameMetadata
    MetalRenderer --> SurfaceProducer : renders to
```

### 2. Native Addon (N-API)

Located in `native-addon/`

**Responsibilities:**

- Import IOSurface via global surface ID
- Provide JavaScript bindings
- Manage resource lifecycle and pointer lifetimes

**Class Diagram:**

```mermaid
classDiagram
    class SharedTextureHandle {
        -IOSurfaceRef surface
        +surface() IOSurfaceRef
        +width() size_t
        +height() size_t
        +pixelFormat() OSType
        +isValid() bool
        +release() void
    }

    class SurfaceImporter {
        +importFromSurfaceId(id) SharedTextureHandle
        +getSurfaceInfoById(id) SurfaceInfo
    }

    class SurfaceInfo {
        +width: number
        +height: number
        +pixelFormat: number
        +bytesPerRow: number
        +surfaceId: number
        +isValid: bool
    }

    SurfaceImporter --> SharedTextureHandle : creates
    SurfaceImporter --> SurfaceInfo : returns
```

**API:**

| Function | Parameter | Return | Description |
|----------|-----------|--------|-------------|
| `importSharedSurfaceById` | `surfaceId: number` | `SharedTextureHandle` | Import IOSurface by global ID |
| `getSurfaceInfoById` | `surfaceId: number` | `SurfaceInfo \| null` | Get surface metadata |
| `getIOSurfaceBuffer` | `surfaceId: number` | `Buffer` | Get buffer for sharedTexture.importSharedTexture |

### 3. Electron Main Process

Located in `electron-app/src/main/`

**Responsibilities:**

- Spawn and manage producer process
- Parse producer stdout for metadata
- Handle IPC from renderer
- Import shared surfaces

**IPC Handlers:**

| Channel | Description |
|---------|-------------|
| `start-producer` | Start the texture producer process |
| `stop-producer` | Stop the producer process |
| `request-frame` | Get current frame from producer |
| `get-surface-info` | Get surface metadata |
| `get-metrics` | Get frame statistics |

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

### Flowchart

```mermaid
flowchart TB
    Producer["Texture Producer<br/>C++ app"]
    Main["Electron Main Process"]
    Addon["Native Addon<br/>importSharedSurfaceById"]
    IOSurface[("IOSurface<br/>shared memory")]
    Renderer["Renderer<br/>WebGPU"]

    Producer -->|"stdout: JSON<br/>surfaceId, width, height"| Main
    Main --> Addon
    Addon --> IOSurface
    IOSurface -->|"sharedTexture"| Renderer
    Renderer -->|"IPC"| Main
```

### Sequence Diagram

```mermaid
sequenceDiagram
    participant P as Texture Producer
    participant M as Main Process
    participant A as Native Addon
    participant R as Renderer

    M->>P: spawn process
    P->>P: create IOSurface (global visibility)
    P->>P: render pattern with Metal
    P->>M: stdout: JSON {surfaceId, width, height}

    R->>M: IPC: request-frame
    M->>A: importSharedSurfaceById(surfaceId)
    A->>A: IOSurfaceLookup(surfaceId)
    A-->>M: SharedTextureHandle

    M->>A: getIOSurfaceBuffer(surfaceId)
    A-->>M: Buffer

    M->>M: sharedTexture.importSharedTexture(buffer)
    M->>R: sharedTexture.sendSharedTexture(frame)

    R->>R: getVideoFrame()
    R->>R: importExternalTexture(videoFrame)
    R->>R: render to canvas via WebGPU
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

| Platform | Shared Memory | Handle Transfer | Notes |
|----------|---------------|-----------------|-------|
| **macOS** | IOSurface | Global surface ID | Current implementation |
| **Windows** | D3D11 Texture | `DuplicateHandle` for NT handle | Requires `IDXGIResource1::CreateSharedHandle` |
| **Linux** | dma-buf/GBM | `sendmsg`/`SCM_RIGHTS` for fd | EGL or Vulkan import |
