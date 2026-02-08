#pragma once

#import <Foundation/Foundation.h>
#import <IOSurface/IOSurface.h>
#import <Metal/Metal.h>
#include <stdint.h>

namespace texture_producer {

/**
 * Configuration for the surface producer
 */
struct SurfaceConfig {
    uint32_t width = 1920;
    uint32_t height = 1080;
    uint32_t pixelFormat = 'BGRA';  // kCVPixelFormatType_32BGRA
    bool globalVisibility = true;
};

/**
 * Metadata emitted with each frame
 */
struct FrameMetadata {
    uint32_t machPort;
    uint32_t surfaceId;
    uint32_t width;
    uint32_t height;
    uint64_t timestamp;
    uint32_t frameNumber;
};

/**
 * SurfaceProducer manages IOSurface creation and lifecycle
 */
class SurfaceProducer {
public:
    explicit SurfaceProducer(const SurfaceConfig& config);
    ~SurfaceProducer();

    // Non-copyable
    SurfaceProducer(const SurfaceProducer&) = delete;
    SurfaceProducer& operator=(const SurfaceProducer&) = delete;

    /**
     * Initialize the IOSurface
     * @return true if successful
     */
    bool initialize();

    /**
     * Get the IOSurface reference
     */
    IOSurfaceRef getSurface() const { return surface_; }

    /**
     * Get the mach port for the surface
     */
    mach_port_t getMachPort() const { return machPort_; }

    /**
     * Get the Metal texture backed by the IOSurface
     */
    id<MTLTexture> getMetalTexture() const { return metalTexture_; }

    /**
     * Get the Metal device
     */
    id<MTLDevice> getMetalDevice() const { return metalDevice_; }

    /**
     * Emit frame metadata to stdout as JSON
     */
    void emitMetadata(uint32_t frameNumber);

    /**
     * Release resources
     */
    void release();

    // Accessors
    uint32_t width() const { return config_.width; }
    uint32_t height() const { return config_.height; }
    uint32_t surfaceId() const { return surfaceId_; }

private:
    SurfaceConfig config_;
    IOSurfaceRef surface_ = nullptr;
    mach_port_t machPort_ = MACH_PORT_NULL;
    id<MTLDevice> metalDevice_ = nil;
    id<MTLTexture> metalTexture_ = nil;
    uint32_t surfaceId_ = 0;
};

}  // namespace texture_producer
