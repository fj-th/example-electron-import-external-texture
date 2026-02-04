#pragma once

#import <IOSurface/IOSurface.h>
#import <Foundation/Foundation.h>
#include <mach/mach.h>
#include <stdint.h>
#include <memory>

namespace shared_texture {

/**
 * Surface information structure
 */
struct SurfaceInfo {
    uint32_t width;
    uint32_t height;
    uint32_t pixelFormat;
    uint32_t bytesPerRow;
    uint32_t surfaceId;
    bool isValid;
};

/**
 * Shared texture handle that wraps IOSurface
 */
class SharedTextureHandle {
public:
    explicit SharedTextureHandle(IOSurfaceRef surface);
    ~SharedTextureHandle();

    // Non-copyable, movable
    SharedTextureHandle(const SharedTextureHandle&) = delete;
    SharedTextureHandle& operator=(const SharedTextureHandle&) = delete;
    SharedTextureHandle(SharedTextureHandle&& other) noexcept;
    SharedTextureHandle& operator=(SharedTextureHandle&& other) noexcept;

    IOSurfaceRef surface() const { return surface_; }
    uint32_t width() const { return width_; }
    uint32_t height() const { return height_; }
    uint32_t pixelFormat() const { return pixelFormat_; }
    bool isValid() const { return surface_ != nullptr; }

    void release();

private:
    IOSurfaceRef surface_;
    uint32_t width_;
    uint32_t height_;
    uint32_t pixelFormat_;
};

/**
 * SurfaceImporter handles mach port operations and IOSurface lookup
 */
class SurfaceImporter {
public:
    SurfaceImporter() = default;
    ~SurfaceImporter() = default;

    /**
     * Import IOSurface from a global surface ID
     * @param surfaceId The global surface ID
     * @return SharedTextureHandle or nullptr on failure
     */
    std::unique_ptr<SharedTextureHandle> importFromSurfaceId(uint32_t surfaceId);

    /**
     * Get surface info from global surface ID
     * @param surfaceId The global surface ID
     * @return SurfaceInfo with isValid=false if invalid
     */
    SurfaceInfo getSurfaceInfoById(uint32_t surfaceId);
};

}  // namespace shared_texture
