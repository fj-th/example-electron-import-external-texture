#!/bin/bash
# Start the complete shared texture pipeline

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if producer binary exists
PRODUCER_BIN="$PROJECT_ROOT/cpp-texture-producer/build/texture-producer"
if [ ! -f "$PRODUCER_BIN" ]; then
    log_warn "Producer binary not found. Building..."
    cd "$PROJECT_ROOT/cpp-texture-producer"
    mkdir -p build
    cd build
    cmake ..
    make -j$(sysctl -n hw.ncpu)
    log_info "Producer built successfully"
fi

# Check if native addon is built
ADDON_DIR="$PROJECT_ROOT/native-addon"
if [ ! -d "$ADDON_DIR/build" ]; then
    log_warn "Native addon not built. Building..."
    cd "$ADDON_DIR"
    npm install
    log_info "Native addon built successfully"
fi

# Install electron-app dependencies if needed
ELECTRON_DIR="$PROJECT_ROOT/electron-app"
if [ ! -d "$ELECTRON_DIR/node_modules" ]; then
    log_warn "Electron app dependencies not installed. Installing..."
    cd "$ELECTRON_DIR"
    npm install
    log_info "Dependencies installed"
fi

# Start the Electron app
log_info "Starting Electron app..."
cd "$ELECTRON_DIR"
npm start
