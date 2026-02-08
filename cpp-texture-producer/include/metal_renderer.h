#pragma once

#import <Metal/Metal.h>
#include <stdint.h>

namespace texture_producer {

/**
 * Pattern types for test rendering
 */
enum class PatternType {
    ColorGradient,   // Smooth color gradient
    Checkerboard,    // Black and white checkerboard
    AnimatedBars,    // Moving color bars
};

/**
 * MetalRenderer handles GPU rendering to IOSurface-backed textures
 */
class MetalRenderer {
public:
    MetalRenderer();
    ~MetalRenderer();

    // Non-copyable
    MetalRenderer(const MetalRenderer&) = delete;
    MetalRenderer& operator=(const MetalRenderer&) = delete;

    /**
     * Initialize Metal device and command queue
     * @param existingDevice Optional existing Metal device to reuse
     * @return true if successful
     */
    bool initialize(id<MTLDevice> existingDevice = nil);

    /**
     * Set the current render target
     * @param texture Metal texture backed by IOSurface
     */
    void setRenderTarget(id<MTLTexture> texture);

    /**
     * Render a pattern to the current render target
     * @param pattern Pattern type to render
     * @param frameNumber Current frame number for animation
     */
    void renderPattern(PatternType pattern, uint32_t frameNumber);

    /**
     * Wait for all GPU work to complete
     */
    void waitForCompletion();

    /**
     * Get the Metal device
     */
    id<MTLDevice> device() const { return device_; }

    /**
     * Get FPS statistics
     */
    double getCurrentFPS() const { return currentFPS_; }
    uint64_t getDroppedFrames() const { return droppedFrames_; }

private:
    void createPipelines();
    id<MTLRenderPipelineState> pipelineForPattern(PatternType pattern) const;

    id<MTLDevice> device_ = nil;
    id<MTLCommandQueue> commandQueue_ = nil;
    id<MTLTexture> renderTarget_ = nil;
    id<MTLRenderPipelineState> gradientPipeline_ = nil;
    id<MTLRenderPipelineState> checkerPipeline_ = nil;
    id<MTLRenderPipelineState> barsPipeline_ = nil;
    id<MTLCommandBuffer> lastCommandBuffer_ = nil;

    double currentFPS_ = 0.0;
    uint64_t droppedFrames_ = 0;
    uint64_t lastFrameTimeMicros_ = 0;
    uint64_t frameCount_ = 0;
};

}  // namespace texture_producer
