#import "surface_producer.h"
#import "metal_renderer.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <signal.h>
#include <unistd.h>
#include <getopt.h>
#include <mach/mach_time.h>

using namespace texture_producer;

static volatile sig_atomic_t g_running = 1;

static void signalHandler(int signal) {
    fprintf(stderr, "Received signal %d, shutting down...\n", signal);
    g_running = 0;
}

static void printUsage(const char* programName) {
    fprintf(stderr, "Usage: %s [options]\n", programName);
    fprintf(stderr, "Options:\n");
    fprintf(stderr, "  -w, --width <pixels>     Surface width (default: 1920)\n");
    fprintf(stderr, "  -h, --height <pixels>    Surface height (default: 1080)\n");
    fprintf(stderr, "  -f, --fps <rate>         Target frame rate (default: 60)\n");
    fprintf(stderr, "  -p, --pattern <type>     Pattern type: gradient, checker, bars (default: gradient)\n");
    fprintf(stderr, "  --help                   Show this help message\n");
}

static void sleepMicros(uint64_t micros) {
    usleep((useconds_t)micros);
}

static uint64_t getTimeMicros() {
    static mach_timebase_info_data_t timebase = {0, 0};
    if (timebase.denom == 0) {
        mach_timebase_info(&timebase);
    }
    uint64_t now = mach_absolute_time();
    return (now * timebase.numer / timebase.denom) / 1000;
}

int main(int argc, char* argv[]) {
    // Default configuration
    SurfaceConfig config;
    config.width = 1920;
    config.height = 1080;
    int targetFPS = 60;
    PatternType pattern = PatternType::ColorGradient;

    // Parse command line options
    static struct option longOptions[] = {
        {"width", required_argument, nullptr, 'w'},
        {"height", required_argument, nullptr, 'h'},
        {"fps", required_argument, nullptr, 'f'},
        {"pattern", required_argument, nullptr, 'p'},
        {"help", no_argument, nullptr, '?'},
        {nullptr, 0, nullptr, 0}
    };

    int opt;
    while ((opt = getopt_long(argc, argv, "w:h:f:p:?", longOptions, nullptr)) != -1) {
        switch (opt) {
            case 'w':
                config.width = (uint32_t)strtoul(optarg, nullptr, 10);
                break;
            case 'h':
                config.height = (uint32_t)strtoul(optarg, nullptr, 10);
                break;
            case 'f':
                targetFPS = atoi(optarg);
                break;
            case 'p':
                if (strcmp(optarg, "checker") == 0) {
                    pattern = PatternType::Checkerboard;
                } else if (strcmp(optarg, "bars") == 0) {
                    pattern = PatternType::AnimatedBars;
                } else {
                    pattern = PatternType::ColorGradient;
                }
                break;
            case '?':
            default:
                printUsage(argv[0]);
                return 0;
        }
    }

    // Setup signal handlers
    signal(SIGINT, signalHandler);
    signal(SIGTERM, signalHandler);

    fprintf(stderr, "Texture Producer starting...\n");
    fprintf(stderr, "Resolution: %ux%u\n", config.width, config.height);
    fprintf(stderr, "Target FPS: %d\n", targetFPS);

    // Initialize surface producer
    SurfaceProducer producer(config);
    if (!producer.initialize()) {
        fprintf(stderr, "Failed to initialize surface producer\n");
        return 1;
    }

    // Initialize Metal renderer
    MetalRenderer renderer;
    if (!renderer.initialize()) {
        fprintf(stderr, "Failed to initialize Metal renderer\n");
        return 1;
    }

    renderer.setRenderTarget(producer.getMetalTexture());

    // Calculate frame interval in microseconds
    uint64_t frameIntervalMicros = 1000000 / targetFPS;
    uint32_t frameNumber = 0;

    // Emit initial ready message
    printf("{\"type\":\"ready\",\"machPort\":%u,\"surfaceId\":%u,\"width\":%u,\"height\":%u}\n",
           producer.getMachPort(), producer.surfaceId(), config.width, config.height);
    fflush(stdout);

    fprintf(stderr, "Producer ready, entering render loop...\n");

    // Main render loop
    while (g_running) {
        uint64_t frameStart = getTimeMicros();

        // Render pattern
        renderer.renderPattern(pattern, frameNumber);

        // Emit frame metadata
        producer.emitMetadata(frameNumber);

        frameNumber++;

        // Log FPS periodically
        if (frameNumber % 300 == 0) {
            fprintf(stderr, "FPS: %.1f Frames: %u\n", renderer.getCurrentFPS(), frameNumber);
        }

        // Frame rate limiting
        uint64_t frameEnd = getTimeMicros();
        uint64_t elapsed = frameEnd - frameStart;
        if (elapsed < frameIntervalMicros) {
            sleepMicros(frameIntervalMicros - elapsed);
        }
    }

    fprintf(stderr, "Shutting down, total frames: %u\n", frameNumber);

    // Emit shutdown message
    printf("{\"type\":\"shutdown\",\"totalFrames\":%u}\n", frameNumber);
    fflush(stdout);

    return 0;
}
