cmake_minimum_required(VERSION 3.20)

# Project configuration
cmake_policy(SET CMP0042 NEW)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_OBJCXX_STANDARD 20)
set(CMAKE_OBJCXX_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

project(shared_texture_addon LANGUAGES CXX OBJCXX)

# Node.js / N-API setup
include_directories(${CMAKE_JS_INC})

# Find required macOS frameworks
find_library(IOSURFACE_FRAMEWORK IOSurface REQUIRED)
find_library(FOUNDATION_FRAMEWORK Foundation REQUIRED)
find_library(COREGRAPHICS_FRAMEWORK CoreGraphics REQUIRED)

# Source files
set(SOURCES
    src/addon.mm
    src/surface_importer.mm
)

# Create the addon library
add_library(${PROJECT_NAME} SHARED ${SOURCES} ${CMAKE_JS_SRC})

# Set library properties
set_target_properties(${PROJECT_NAME} PROPERTIES
    PREFIX ""
    SUFFIX ".node"
)

# Link libraries and frameworks
target_link_libraries(${PROJECT_NAME} PRIVATE
    ${CMAKE_JS_LIB}
    ${IOSURFACE_FRAMEWORK}
    ${FOUNDATION_FRAMEWORK}
    ${COREGRAPHICS_FRAMEWORK}
)

# Include node-addon-api
execute_process(
    COMMAND node -p "require('node-addon-api').include"
    WORKING_DIRECTORY ${CMAKE_SOURCE_DIR}
    OUTPUT_VARIABLE NODE_ADDON_API_DIR
    OUTPUT_STRIP_TRAILING_WHITESPACE
)
string(REPLACE "\"" "" NODE_ADDON_API_DIR ${NODE_ADDON_API_DIR})

target_include_directories(${PROJECT_NAME} PRIVATE
    ${NODE_ADDON_API_DIR}
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

# Define NAPI_VERSION
target_compile_definitions(${PROJECT_NAME} PRIVATE
    NAPI_VERSION=8
    NAPI_CPP_EXCEPTIONS
)

# Find the macOS SDK for C++ headers
execute_process(
    COMMAND xcrun --show-sdk-path
    OUTPUT_VARIABLE MACOS_SDK_PATH
    OUTPUT_STRIP_TRAILING_WHITESPACE
)

# Add C++ standard library include path explicitly
target_include_directories(${PROJECT_NAME} PRIVATE
    ${MACOS_SDK_PATH}/usr/include/c++/v1
)

# Compiler flags - need stdlib=libc++ for Objective-C++ to find C++ headers
target_compile_options(${PROJECT_NAME} PRIVATE
    -Wall
    -Wextra
    -fobjc-arc
    -stdlib=libc++
)

# Link C++ standard library
target_link_libraries(${PROJECT_NAME} PRIVATE
    c++
)
