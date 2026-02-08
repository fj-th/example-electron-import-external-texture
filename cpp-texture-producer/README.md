# Texture Producer (C++/Metal)

A standalone macOS command-line application that creates an IOSurface with global visibility, renders animated patterns using Metal, and emits frame metadata as JSON on stdout. Designed to be spawned as a child process by the Electron app.

## Build

**Prerequisites:**
- macOS 14+ (Apple Silicon or Intel)
- CMake 3.20+
- Xcode Command Line Tools (`xcode-select --install`)

```bash
mkdir build && cd build
cmake ..
make
```

The resulting binary is `build/texture-producer`.

## Usage

```bash
./build/texture-producer [options]
```

### CLI Flags

| Flag | Long | Default | Description |
|------|------|---------|-------------|
| `-w` | `--width` | `1920` | Surface width in pixels |
| `-H` | `--Height` | `1080` | Surface height in pixels |
| `-h` | `--height` | `1080` | Surface height in pixels (alias) |
| `-f` | `--fps` | `60` | Target frame rate |
| `-p` | `--pattern` | `gradient` | Pattern type: `gradient`, `checker`, `bars` |
| | `--help` | | Show help message |

### Examples

```bash
# 4K at 30 FPS with checkerboard
./build/texture-producer -w 3840 -H 2160 -f 30 -p checker

# 720p animated bars
./build/texture-producer -w 1280 -H 720 -p bars
```

## Output Protocol

The producer communicates with its parent process via JSON messages on stdout. Diagnostic output goes to stderr.

### Message Types

**`ready`** - Emitted once after initialization:

```json
{"type":"ready","machPort":1234,"surfaceId":5678,"width":1920,"height":1080}
```

**`frame`** - Emitted after each rendered frame:

```json
{"type":"frame","surfaceId":5678,"width":1920,"height":1080,"timestamp":1234567890,"frameNumber":42}
```

**`shutdown`** - Emitted when the process exits:

```json
{"type":"shutdown","totalFrames":3000}
```

## Architecture

### Classes

- **`SurfaceProducer`** - Creates and manages the IOSurface with global visibility. Provides the IOSurface reference, Mach port, Metal texture, and Metal device. Emits frame metadata to stdout.
- **`MetalRenderer`** - Renders animated test patterns to a Metal texture. Supports three pattern types and tracks FPS statistics. Can share a Metal device with SurfaceProducer to avoid duplicate device creation.
- **`SurfaceConfig`** - Configuration struct: width, height, pixel format (`BGRA`), and global visibility flag.
- **`FrameMetadata`** - Per-frame data: Mach port, surface ID, dimensions, timestamp, and frame number.

### Pattern Types

| Enum Value | CLI Name | Description |
|------------|----------|-------------|
| `ColorGradient` | `gradient` | Smooth animated color gradient |
| `Checkerboard` | `checker` | Black and white checkerboard |
| `AnimatedBars` | `bars` | Moving colored bars |

### Signal Handling

The producer handles `SIGINT` and `SIGTERM` gracefully, exiting the render loop and emitting a shutdown message.

## macOS Framework Dependencies

| Framework | Purpose |
|-----------|---------|
| Metal | GPU rendering and compute |
| Foundation | Objective-C runtime / basic types |
| CoreGraphics | Pixel format definitions |
| IOSurface | Shared GPU memory surface creation |
| QuartzCore | Display timing support |
