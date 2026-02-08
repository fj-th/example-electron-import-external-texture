# Native Addon (N-API)

A Node.js native addon that provides JavaScript bindings for macOS IOSurface operations. It imports IOSurfaces by global surface ID and returns handles compatible with Electron's `sharedTexture.importSharedTexture()` API.

## Build

**Prerequisites:**
- Node.js 20+
- CMake 3.20+
- Xcode Command Line Tools

```bash
npm install
```

This runs `cmake-js compile` automatically. To rebuild after C++ changes:

```bash
npm run rebuild
```

Other scripts:

| Script | Command | Description |
|--------|---------|-------------|
| `install` | `cmake-js compile` | Build the addon |
| `build` | `cmake-js build` | Build (incremental) |
| `rebuild` | `cmake-js rebuild` | Clean and rebuild |
| `clean` | `cmake-js clean` | Remove build artifacts |
| `test` | `node --test test/test.js` | Run tests |

## API Reference

```javascript
const addon = require('shared-texture-addon');
```

### `importSharedSurfaceById(surfaceId)`

Import an IOSurface by its global surface ID.

- **Parameter:** `surfaceId` (`number`) - The global IOSurface ID
- **Returns:** `SharedTextureHandle` - A handle wrapping the IOSurface
- **Throws:** `TypeError` if the argument is not a number; `Error` if the import fails

```javascript
const handle = addon.importSharedSurfaceById(surfaceId);
console.log(handle.width, handle.height, handle.isValid);
handle.release();
```

### `getSurfaceInfoById(surfaceId)`

Get metadata about an IOSurface without creating a full handle.

- **Parameter:** `surfaceId` (`number`) - The global IOSurface ID
- **Returns:** `SurfaceInfo | null` - Surface metadata, or `null` if invalid
- **Throws:** `TypeError` if the argument is not a number

```javascript
const info = addon.getSurfaceInfoById(surfaceId);
if (info) {
  console.log(info.width, info.height, info.bytesPerRow);
}
```

**`SurfaceInfo` object:**

| Property | Type | Description |
|----------|------|-------------|
| `width` | `number` | Surface width in pixels |
| `height` | `number` | Surface height in pixels |
| `pixelFormat` | `number` | Pixel format (e.g. `1111970369` for BGRA) |
| `bytesPerRow` | `number` | Bytes per row |
| `surfaceId` | `number` | The global surface ID |

### `getIOSurfaceBuffer(surfaceId)`

Get the IOSurface reference as a `Buffer` for use with Electron's `sharedTexture.importSharedTexture()`. The buffer contains the 8-byte `IOSurfaceRef` pointer.

- **Parameter:** `surfaceId` (`number`) - The global IOSurface ID
- **Returns:** `Buffer` - An 8-byte buffer containing the IOSurfaceRef pointer
- **Throws:** `TypeError` if the argument is not a number; `Error` if the lookup fails

```javascript
const buffer = addon.getIOSurfaceBuffer(surfaceId);
const imported = sharedTexture.importSharedTexture({
  textureInfo: {
    pixelFormat: 'bgra',
    codedSize: { width, height },
    handle: { ioSurface: buffer },
  },
});
```

### `isAvailable()`

Check whether the addon is loaded and functional.

- **Returns:** `boolean` - Always `true` when the addon is loaded

### `getVersion()`

Get the addon version string.

- **Returns:** `string` - Semver version (e.g. `"0.1.0"`)

## SharedTextureHandle

The object returned by `importSharedSurfaceById()`.

| Property/Method | Type | Description |
|-----------------|------|-------------|
| `width` | `number` (readonly) | Surface width in pixels |
| `height` | `number` (readonly) | Surface height in pixels |
| `pixelFormat` | `number` (readonly) | Pixel format code |
| `isValid` | `boolean` (readonly) | Whether the handle holds a valid surface |
| `surface` | `External` (readonly) | Raw IOSurfaceRef pointer |
| `release()` | `void` | Release the IOSurface reference |

The handle releases its IOSurface reference automatically on garbage collection, but calling `release()` explicitly is recommended for deterministic cleanup.

## Testing

```bash
npm test
```

Runs 8 tests across 6 suites using Node.js built-in test runner (`node:test`). Tests cover:
- `isAvailable()` returns `true`
- `getVersion()` returns a semver string
- `importSharedSurfaceById()` validates arguments and rejects invalid IDs
- `getSurfaceInfoById()` validates arguments and returns `null` for invalid IDs
- `getIOSurfaceBuffer()` rejects invalid IDs

## Integration with Electron

```javascript
const { sharedTexture } = require('electron');
const addon = require('shared-texture-addon');

// 1. Import the surface by global ID
const handle = addon.importSharedSurfaceById(surfaceId);

// 2. Get the IOSurface buffer for Electron
const buffer = addon.getIOSurfaceBuffer(surfaceId);

// 3. Import into Electron's sharedTexture system
const imported = sharedTexture.importSharedTexture({
  textureInfo: {
    pixelFormat: 'bgra',
    codedSize: { width: handle.width, height: handle.height },
    handle: { ioSurface: buffer },
  },
});

// 4. Send to renderer
await sharedTexture.sendSharedTexture(
  { frame: webContents.mainFrame, importedSharedTexture: imported },
  { width: handle.width, height: handle.height }
);
```
