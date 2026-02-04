#import "metal_renderer.h"
#include <stdio.h>
#include <mach/mach_time.h>

namespace texture_producer {

// Simple vertex shader for fullscreen quad
static const char* shaderSource = R"(
#include <metal_stdlib>
using namespace metal;

struct VertexOut {
    float4 position [[position]];
    float2 texCoord;
};

vertex VertexOut vertexShader(uint vertexID [[vertex_id]]) {
    float2 positions[6] = {
        float2(-1, -1), float2(1, -1), float2(-1, 1),
        float2(-1, 1), float2(1, -1), float2(1, 1)
    };
    float2 texCoords[6] = {
        float2(0, 1), float2(1, 1), float2(0, 0),
        float2(0, 0), float2(1, 1), float2(1, 0)
    };

    VertexOut out;
    out.position = float4(positions[vertexID], 0, 1);
    out.texCoord = texCoords[vertexID];
    return out;
}

fragment float4 gradientFragment(VertexOut in [[stage_in]],
                                  constant float& time [[buffer(0)]]) {
    float r = in.texCoord.x;
    float g = in.texCoord.y;
    float b = 0.5 + 0.5 * sin(time * 2.0);
    return float4(r, g, b, 1.0);
}

fragment float4 checkerboardFragment(VertexOut in [[stage_in]],
                                      constant float& time [[buffer(0)]]) {
    int x = int(in.texCoord.x * 16.0);
    int y = int(in.texCoord.y * 16.0);
    float c = float((x + y) % 2);
    return float4(c, c, c, 1.0);
}

fragment float4 barsFragment(VertexOut in [[stage_in]],
                              constant float& time [[buffer(0)]]) {
    float offset = fmod(time * 0.5, 1.0);
    float bar = fmod(in.texCoord.x + offset, 0.2);

    if (bar < 0.04) return float4(1, 0, 0, 1);      // Red
    else if (bar < 0.08) return float4(0, 1, 0, 1); // Green
    else if (bar < 0.12) return float4(0, 0, 1, 1); // Blue
    else if (bar < 0.16) return float4(1, 1, 0, 1); // Yellow
    else return float4(1, 0, 1, 1);                  // Magenta
}
)";

static id<MTLRenderPipelineState> BuildPipeline(id<MTLDevice> device,
                                                id<MTLLibrary> library,
                                                id<MTLFunction> vertexFunc,
                                                NSString* fragmentName) {
    NSError* error = nil;
    id<MTLFunction> fragmentFunc = [library newFunctionWithName:fragmentName];
    if (!fragmentFunc) {
        fprintf(stderr, "Failed to load fragment %s\n", fragmentName.UTF8String);
        return nil;
    }

    MTLRenderPipelineDescriptor* pipelineDesc = [[MTLRenderPipelineDescriptor alloc] init];
    pipelineDesc.vertexFunction = vertexFunc;
    pipelineDesc.fragmentFunction = fragmentFunc;
    pipelineDesc.colorAttachments[0].pixelFormat = MTLPixelFormatBGRA8Unorm;

    id<MTLRenderPipelineState> pipeline =
        [device newRenderPipelineStateWithDescriptor:pipelineDesc error:&error];
    if (error) {
        fprintf(stderr, "Pipeline creation error for %s: %s\n",
                fragmentName.UTF8String,
                [[error localizedDescription] UTF8String]);
        return nil;
    }

    return pipeline;
}

MetalRenderer::MetalRenderer() {}

MetalRenderer::~MetalRenderer() {
    @autoreleasepool {
        gradientPipeline_ = nil;
        checkerPipeline_ = nil;
        barsPipeline_ = nil;
        commandQueue_ = nil;
        device_ = nil;
        renderTarget_ = nil;
    }
}

bool MetalRenderer::initialize() {
    @autoreleasepool {
        device_ = MTLCreateSystemDefaultDevice();
        if (!device_) {
            fprintf(stderr, "Failed to create Metal device\n");
            return false;
        }

        commandQueue_ = [device_ newCommandQueue];
        if (!commandQueue_) {
            fprintf(stderr, "Failed to create command queue\n");
            return false;
        }

        createPipelines();

        fprintf(stderr, "MetalRenderer initialized\n");
        return true;
    }
}

void MetalRenderer::createPipelines() {
    @autoreleasepool {
        NSError* error = nil;

        // Compile shader library
        id<MTLLibrary> library = [device_ newLibraryWithSource:
            [NSString stringWithUTF8String:shaderSource]
            options:nil
            error:&error];

        if (error) {
            fprintf(stderr, "Shader compilation error: %s\n",
                    [[error localizedDescription] UTF8String]);
            return;
        }

        id<MTLFunction> vertexFunc = [library newFunctionWithName:@"vertexShader"];
        if (!vertexFunc) {
            fprintf(stderr, "Failed to load vertex shader\n");
            return;
        }

        gradientPipeline_ = BuildPipeline(device_, library, vertexFunc, @"gradientFragment");
        checkerPipeline_ = BuildPipeline(device_, library, vertexFunc, @"checkerboardFragment");
        barsPipeline_ = BuildPipeline(device_, library, vertexFunc, @"barsFragment");
    }
}

void MetalRenderer::setRenderTarget(id<MTLTexture> texture) {
    renderTarget_ = texture;
}

void MetalRenderer::renderPattern(PatternType pattern, uint32_t frameNumber) {
    @autoreleasepool {
        id<MTLRenderPipelineState> pipeline = pipelineForPattern(pattern);
        if (!renderTarget_ || !pipeline) {
            return;
        }

        // Track FPS
        uint64_t now = mach_absolute_time();
        if (lastFrameTime_ > 0) {
            mach_timebase_info_data_t timebase;
            mach_timebase_info(&timebase);
            double elapsed = double(now - lastFrameTime_) * timebase.numer / timebase.denom / 1e9;
            currentFPS_ = 1.0 / elapsed;
        }
        lastFrameTime_ = now;
        frameCount_++;

        id<MTLCommandBuffer> commandBuffer = [commandQueue_ commandBuffer];

        MTLRenderPassDescriptor* passDesc = [MTLRenderPassDescriptor renderPassDescriptor];
        passDesc.colorAttachments[0].texture = renderTarget_;
        passDesc.colorAttachments[0].loadAction = MTLLoadActionClear;
        passDesc.colorAttachments[0].storeAction = MTLStoreActionStore;
        passDesc.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 1);

        id<MTLRenderCommandEncoder> encoder =
            [commandBuffer renderCommandEncoderWithDescriptor:passDesc];

        [encoder setRenderPipelineState:pipeline];

        // Pass time as uniform
        float time = float(frameNumber) / 60.0f;
        [encoder setFragmentBytes:&time length:sizeof(float) atIndex:0];

        // Draw fullscreen quad
        [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:6];

        [encoder endEncoding];
        [commandBuffer commit];
    }
}

id<MTLRenderPipelineState> MetalRenderer::pipelineForPattern(PatternType pattern) const {
    switch (pattern) {
        case PatternType::Checkerboard:
            if (checkerPipeline_) return checkerPipeline_;
            break;
        case PatternType::AnimatedBars:
            if (barsPipeline_) return barsPipeline_;
            break;
        case PatternType::ColorGradient:
        default:
            if (gradientPipeline_) return gradientPipeline_;
            break;
    }
    if (gradientPipeline_) return gradientPipeline_;
    if (checkerPipeline_) return checkerPipeline_;
    return barsPipeline_;
}

void MetalRenderer::waitForCompletion() {
    @autoreleasepool {
        id<MTLCommandBuffer> commandBuffer = [commandQueue_ commandBuffer];
        [commandBuffer commit];
        [commandBuffer waitUntilCompleted];
    }
}

}  // namespace texture_producer
