# Development Guide

## Prerequisites

| Requirement | Minimum Version | Check Command |
|-------------|----------------|---------------|
| macOS | 14+ (Sonoma) | `sw_vers` |
| Xcode CLI Tools | Latest | `xcode-select -p` |
| Node.js | 20+ | `node --version` |
| npm | 10+ | `npm --version` |
| CMake | 3.20+ | `cmake --version` |
| Electron | 40+ | Listed in electron-app/package.json |

Install Xcode Command Line Tools if not present:

```bash
xcode-select --install
```

## Building Each Component

### 1. C++ Texture Producer

```bash
cd cpp-texture-producer
mkdir -p build && cd build
cmake ..
make -j$(sysctl -n hw.ncpu)
```

The binary is written to `cpp-texture-producer/build/texture-producer`.

### 2. Native Addon

```bash
cd native-addon
npm install
```

This uses `cmake-js` to compile the Objective-C++ addon. The compiled `.node` file is placed in `native-addon/build/Release/`.

### 3. Electron App

```bash
cd electron-app
npm install
```

The electron-app depends on the native addon via a `file:../native-addon` link, so the addon must be built first.

### One-Command Build

From the project root:

```bash
./scripts/build_all.sh
```

This builds all three components in order and installs dependencies.

## Running

```bash
cd electron-app
npm start
```

Or use the pipeline script:

```bash
./scripts/start_pipeline.sh
```

## Running Tests

```bash
cd native-addon
npm test
```

This runs 8 tests across 6 suites using the Node.js built-in `node:test` runner.

## Development Workflow

1. **C++ changes** - Edit files in `cpp-texture-producer/src/` or `include/`, then rebuild:
   ```bash
   cd cpp-texture-producer/build && make
   ```

2. **Native addon changes** - Edit `native-addon/src/addon.mm`, then rebuild:
   ```bash
   cd native-addon && npm run rebuild
   ```

3. **Electron app changes** - Edit files in `electron-app/src/`. No build step needed; restart the app:
   ```bash
   cd electron-app && npm start
   ```

4. **Debugging** - Set `NODE_ENV=development` to auto-open DevTools:
   ```bash
   NODE_ENV=development npm start
   ```

## Troubleshooting

### CMake not found

```
cmake: command not found
```

Install CMake via Homebrew:

```bash
brew install cmake
```

Or download from [cmake.org](https://cmake.org/download/).

### Xcode Command Line Tools not installed

```
xcode-select: error: command line tools are not installed
```

Install them:

```bash
xcode-select --install
```

### Native addon build fails with "no member named..." or similar C++ errors

Ensure you have the latest Xcode CLI tools and the correct C++ standard:

```bash
xcode-select --install
sudo xcode-select --reset
```

The project requires C++20 and Objective-C++20.

### IOSurface lookup returns null

The texture producer must be running and have emitted a `ready` message before the Electron app can look up its surface. Common causes:

- The producer binary was not built or is not at the expected path (`cpp-texture-producer/build/texture-producer`)
- The producer crashed during initialization (check stderr output)
- The surface ID has become stale (producer was restarted)

### Electron version mismatch

```
Error: The module was compiled against a different Node.js version
```

The native addon must be compiled against the same Node.js version that Electron uses internally. Rebuild the addon after updating Electron:

```bash
cd native-addon
npm run rebuild
```

If using `electron-rebuild`:

```bash
npx electron-rebuild -w shared-texture-addon
```

### sharedTexture module not available

```
sharedTexture module in preload: not available
```

The `sharedTexture` API requires Electron 40+. Check your installed version:

```bash
npx electron --version
```

### Native addon not loading in Electron

```
Failed to load native addon: ...
```

Possible causes:
- The addon was not built (`cd native-addon && npm install`)
- Architecture mismatch (ensure the addon is built for the same architecture as Electron - `arm64` on Apple Silicon, `x64` on Intel)
- The `file:../native-addon` dependency link is broken (run `npm install` in `electron-app/`)
