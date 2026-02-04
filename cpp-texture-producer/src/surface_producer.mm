#import "surface_producer.h"
#import <mach/mach.h>
#include <stdio.h>
#include <mach/mach_time.h>

namespace texture_producer {

static uint64_t getTimestampMicros() {
    static mach_timebase_info_data_t timebase = {0, 0};
    if (timebase.denom == 0) {
        mach_timebase_info(&timebase);
    }
    uint64_t now = mach_absolute_time();
    return (now * timebase.numer / timebase.denom) / 1000;
}

SurfaceProducer::SurfaceProducer(const SurfaceConfig& config) : config_(config) {}

SurfaceProducer::~SurfaceProducer() {
    release();
}

bool SurfaceProducer::initialize() {
    @autoreleasepool {
        // Create Metal device
        metalDevice_ = MTLCreateSystemDefaultDevice();
        if (!metalDevice_) {
            fprintf(stderr, "Failed to create Metal device\n");
            return false;
        }

        // Create IOSurface properties
        NSDictionary* properties = @{
            (id)kIOSurfaceWidth: @(config_.width),
            (id)kIOSurfaceHeight: @(config_.height),
            (id)kIOSurfaceBytesPerElement: @4,
            (id)kIOSurfaceBytesPerRow: @(config_.width * 4),
            (id)kIOSurfaceAllocSize: @(config_.width * config_.height * 4),
            (id)kIOSurfacePixelFormat: @(config_.pixelFormat),
            (id)kIOSurfaceIsGlobal: @(config_.globalVisibility),
        };

        // Create the IOSurface
        surface_ = IOSurfaceCreate((__bridge CFDictionaryRef)properties);
        if (!surface_) {
            fprintf(stderr, "Failed to create IOSurface\n");
            return false;
        }

        surfaceId_ = IOSurfaceGetID(surface_);

        // Create mach port for sharing
        machPort_ = IOSurfaceCreateMachPort(surface_);
        if (machPort_ == MACH_PORT_NULL) {
            fprintf(stderr, "Failed to create mach port for IOSurface\n");
            return false;
        }

        // Create Metal texture descriptor
        MTLTextureDescriptor* texDesc = [MTLTextureDescriptor
            texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm
                                         width:config_.width
                                        height:config_.height
                                     mipmapped:NO];
        texDesc.usage = MTLTextureUsageRenderTarget | MTLTextureUsageShaderRead;
        texDesc.storageMode = MTLStorageModeShared;

        // Create Metal texture from IOSurface
        metalTexture_ = [metalDevice_ newTextureWithDescriptor:texDesc
                                                     iosurface:surface_
                                                         plane:0];
        if (!metalTexture_) {
            fprintf(stderr, "Failed to create Metal texture from IOSurface\n");
            return false;
        }

        fprintf(stderr, "SurfaceProducer initialized: %ux%u surfaceId=%u\n",
                config_.width, config_.height, surfaceId_);

        return true;
    }
}

void SurfaceProducer::emitMetadata(uint32_t frameNumber) {
    uint64_t timestamp = getTimestampMicros();

    // Output JSON metadata to stdout
    printf("{\"type\":\"frame\","
           "\"machPort\":%u,"
           "\"surfaceId\":%u,"
           "\"width\":%u,"
           "\"height\":%u,"
           "\"timestamp\":%llu,"
           "\"frameNumber\":%u}\n",
           machPort_, surfaceId_, config_.width, config_.height,
           timestamp, frameNumber);
    fflush(stdout);
}

void SurfaceProducer::release() {
    @autoreleasepool {
        if (metalTexture_) {
            metalTexture_ = nil;
        }

        if (machPort_ != MACH_PORT_NULL) {
            mach_port_deallocate(mach_task_self(), machPort_);
            machPort_ = MACH_PORT_NULL;
        }

        if (surface_) {
            CFRelease(surface_);
            surface_ = nullptr;
        }

        metalDevice_ = nil;
    }
}

}  // namespace texture_producer
