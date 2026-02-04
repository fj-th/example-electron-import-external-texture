#import "surface_importer.h"
#include <stdio.h>

namespace shared_texture {

SharedTextureHandle::SharedTextureHandle(IOSurfaceRef surface)
    : surface_(surface)
    , width_(0)
    , height_(0)
    , pixelFormat_(0) {
    if (surface_) {
        CFRetain(surface_);
        width_ = static_cast<uint32_t>(IOSurfaceGetWidth(surface_));
        height_ = static_cast<uint32_t>(IOSurfaceGetHeight(surface_));
        pixelFormat_ = IOSurfaceGetPixelFormat(surface_);
    }
}

SharedTextureHandle::~SharedTextureHandle() {
    release();
}

SharedTextureHandle::SharedTextureHandle(SharedTextureHandle&& other) noexcept
    : surface_(other.surface_)
    , width_(other.width_)
    , height_(other.height_)
    , pixelFormat_(other.pixelFormat_) {
    other.surface_ = nullptr;
    other.width_ = 0;
    other.height_ = 0;
    other.pixelFormat_ = 0;
}

SharedTextureHandle& SharedTextureHandle::operator=(SharedTextureHandle&& other) noexcept {
    if (this != &other) {
        release();
        surface_ = other.surface_;
        width_ = other.width_;
        height_ = other.height_;
        pixelFormat_ = other.pixelFormat_;
        other.surface_ = nullptr;
        other.width_ = 0;
        other.height_ = 0;
        other.pixelFormat_ = 0;
    }
    return *this;
}

void SharedTextureHandle::release() {
    if (surface_) {
        CFRelease(surface_);
        surface_ = nullptr;
    }
    width_ = 0;
    height_ = 0;
    pixelFormat_ = 0;
}

std::unique_ptr<SharedTextureHandle> SurfaceImporter::importFromSurfaceId(uint32_t surfaceId) {
    @autoreleasepool {
        if (surfaceId == 0) {
            fprintf(stderr, "Invalid surface ID: 0\n");
            return nullptr;
        }

        // Lookup IOSurface by global ID
        IOSurfaceRef surface = IOSurfaceLookup(surfaceId);
        if (!surface) {
            fprintf(stderr, "Failed to lookup IOSurface from ID: %u\n", surfaceId);
            return nullptr;
        }

        auto handle = std::make_unique<SharedTextureHandle>(surface);

        // Release our reference since SharedTextureHandle retains it
        CFRelease(surface);

        return handle;
    }
}

SurfaceInfo SurfaceImporter::getSurfaceInfoById(uint32_t surfaceId) {
    SurfaceInfo info{};
    info.isValid = false;

    @autoreleasepool {
        if (surfaceId == 0) {
            return info;
        }

        IOSurfaceRef surface = IOSurfaceLookup(surfaceId);
        if (!surface) {
            return info;
        }

        info.width = static_cast<uint32_t>(IOSurfaceGetWidth(surface));
        info.height = static_cast<uint32_t>(IOSurfaceGetHeight(surface));
        info.pixelFormat = IOSurfaceGetPixelFormat(surface);
        info.bytesPerRow = static_cast<uint32_t>(IOSurfaceGetBytesPerRow(surface));
        info.surfaceId = IOSurfaceGetID(surface);
        info.isValid = true;

        CFRelease(surface);
        return info;
    }
}

}  // namespace shared_texture
