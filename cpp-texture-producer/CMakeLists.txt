cmake_minimum_required(VERSION 3.20)
project(TextureProducer LANGUAGES CXX OBJCXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_OBJCXX_STANDARD 20)
set(CMAKE_OBJCXX_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

# Find required frameworks
find_library(METAL_FRAMEWORK Metal REQUIRED)
find_library(FOUNDATION_FRAMEWORK Foundation REQUIRED)
find_library(COREGRAPHICS_FRAMEWORK CoreGraphics REQUIRED)
find_library(IOSURFACE_FRAMEWORK IOSurface REQUIRED)
find_library(QUARTZCORE_FRAMEWORK QuartzCore REQUIRED)

# Source files
set(SOURCES
    src/main.mm
    src/surface_producer.mm
    src/metal_renderer.mm
)

# Create executable
add_executable(texture-producer ${SOURCES})

# Link frameworks
target_link_libraries(texture-producer PRIVATE
    ${METAL_FRAMEWORK}
    ${FOUNDATION_FRAMEWORK}
    ${COREGRAPHICS_FRAMEWORK}
    ${IOSURFACE_FRAMEWORK}
    ${QUARTZCORE_FRAMEWORK}
)

# Include directories
target_include_directories(texture-producer PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

# Compiler flags
target_compile_options(texture-producer PRIVATE
    -Wall
    -Wextra
    -fobjc-arc
)

# Install target
install(TARGETS texture-producer
    RUNTIME DESTINATION bin
)
