#include <napi.h>
#import "surface_importer.h"
#include <memory>

namespace {

// Global singleton importer instance. Only one instance per addon load;
// multiple simultaneous imports share this importer's state.
shared_texture::SurfaceImporter g_importer;

// Version string
constexpr const char* ADDON_VERSION = "0.1.0";

/**
 * Weak reference handle for garbage collection cleanup
 */
class SharedTextureRef : public Napi::ObjectWrap<SharedTextureRef> {
public:
    static Napi::Object Init(Napi::Env env, Napi::Object exports);
    explicit SharedTextureRef(const Napi::CallbackInfo& info);
    ~SharedTextureRef();

    void SetHandle(std::unique_ptr<shared_texture::SharedTextureHandle> handle);

private:
    Napi::Value GetWidth(const Napi::CallbackInfo& info);
    Napi::Value GetHeight(const Napi::CallbackInfo& info);
    Napi::Value GetPixelFormat(const Napi::CallbackInfo& info);
    Napi::Value IsValid(const Napi::CallbackInfo& info);
    Napi::Value GetSurface(const Napi::CallbackInfo& info);
    void Release(const Napi::CallbackInfo& info);

    std::unique_ptr<shared_texture::SharedTextureHandle> handle_;
};

Napi::Object SharedTextureRef::Init(Napi::Env env, Napi::Object exports) {
    Napi::Function func = DefineClass(env, "SharedTextureHandle", {
        InstanceAccessor<&SharedTextureRef::GetWidth>("width"),
        InstanceAccessor<&SharedTextureRef::GetHeight>("height"),
        InstanceAccessor<&SharedTextureRef::GetPixelFormat>("pixelFormat"),
        InstanceAccessor<&SharedTextureRef::IsValid>("isValid"),
        InstanceAccessor<&SharedTextureRef::GetSurface>("surface"),
        InstanceMethod<&SharedTextureRef::Release>("release"),
    });

    Napi::FunctionReference* constructor = new Napi::FunctionReference();
    *constructor = Napi::Persistent(func);
    // Store constructor reference as instance data for the environment lifetime.
    // This is intentionally never freed — it persists for the addon's lifetime
    // and is cleaned up when the environment is torn down.
    env.SetInstanceData(constructor);

    exports.Set("SharedTextureHandle", func);
    return exports;
}

SharedTextureRef::SharedTextureRef(const Napi::CallbackInfo& info)
    : Napi::ObjectWrap<SharedTextureRef>(info) {}

SharedTextureRef::~SharedTextureRef() {
    handle_.reset();
}

void SharedTextureRef::SetHandle(std::unique_ptr<shared_texture::SharedTextureHandle> handle) {
    handle_ = std::move(handle);
}

Napi::Value SharedTextureRef::GetWidth(const Napi::CallbackInfo& info) {
    return Napi::Number::New(info.Env(), handle_ ? handle_->width() : 0);
}

Napi::Value SharedTextureRef::GetHeight(const Napi::CallbackInfo& info) {
    return Napi::Number::New(info.Env(), handle_ ? handle_->height() : 0);
}

Napi::Value SharedTextureRef::GetPixelFormat(const Napi::CallbackInfo& info) {
    return Napi::Number::New(info.Env(), handle_ ? handle_->pixelFormat() : 0);
}

Napi::Value SharedTextureRef::IsValid(const Napi::CallbackInfo& info) {
    return Napi::Boolean::New(info.Env(), handle_ && handle_->isValid());
}

Napi::Value SharedTextureRef::GetSurface(const Napi::CallbackInfo& info) {
    if (!handle_ || !handle_->isValid()) {
        return info.Env().Null();
    }
    // Return the surface pointer as an external
    return Napi::External<void>::New(info.Env(),
        const_cast<void*>(static_cast<const void*>(handle_->surface())));
}

void SharedTextureRef::Release(const Napi::CallbackInfo& info) {
    if (handle_) {
        handle_->release();
    }
}

/**
 * Import IOSurface from a global surface ID
 */
Napi::Value ImportSharedSurfaceById(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();

    if (info.Length() < 1 || !info[0].IsNumber()) {
        Napi::TypeError::New(env, "Expected surface ID number").ThrowAsJavaScriptException();
        return env.Null();
    }

    uint32_t surfaceId = info[0].As<Napi::Number>().Uint32Value();

    auto handle = g_importer.importFromSurfaceId(surfaceId);
    if (!handle) {
        Napi::Error::New(env, "Failed to import surface from ID").ThrowAsJavaScriptException();
        return env.Null();
    }

    // Create JavaScript wrapper object
    Napi::FunctionReference* constructor = env.GetInstanceData<Napi::FunctionReference>();
    Napi::Object obj = constructor->New({});
    SharedTextureRef* ref = Napi::ObjectWrap<SharedTextureRef>::Unwrap(obj);
    ref->SetHandle(std::move(handle));

    return obj;
}

/**
 * Get surface info from global surface ID
 */
Napi::Value GetSurfaceInfoById(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();

    if (info.Length() < 1 || !info[0].IsNumber()) {
        Napi::TypeError::New(env, "Expected surface ID number").ThrowAsJavaScriptException();
        return env.Null();
    }

    uint32_t surfaceId = info[0].As<Napi::Number>().Uint32Value();

    shared_texture::SurfaceInfo surfaceInfo = g_importer.getSurfaceInfoById(surfaceId);

    if (!surfaceInfo.isValid) {
        return env.Null();
    }

    Napi::Object result = Napi::Object::New(env);
    result.Set("width", Napi::Number::New(env, surfaceInfo.width));
    result.Set("height", Napi::Number::New(env, surfaceInfo.height));
    result.Set("pixelFormat", Napi::Number::New(env, surfaceInfo.pixelFormat));
    result.Set("bytesPerRow", Napi::Number::New(env, surfaceInfo.bytesPerRow));
    result.Set("surfaceId", Napi::Number::New(env, surfaceInfo.surfaceId));

    return result;
}

/**
 * Get IOSurface as a Buffer for Electron's sharedTexture API
 * The buffer contains the IOSurfaceRef pointer (8 bytes on 64-bit)
 * This version uses surface ID for cross-process lookup
 */
Napi::Value GetIOSurfaceBuffer(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();

    if (info.Length() < 1 || !info[0].IsNumber()) {
        Napi::TypeError::New(env, "Expected surface ID number").ThrowAsJavaScriptException();
        return env.Null();
    }

    uint32_t surfaceId = info[0].As<Napi::Number>().Uint32Value();

    // Lookup the IOSurface from the global surface ID
    IOSurfaceRef surface = IOSurfaceLookup(surfaceId);
    if (!surface) {
        Napi::Error::New(env, "Failed to lookup IOSurface from ID").ThrowAsJavaScriptException();
        return env.Null();
    }

    // Create a buffer containing the IOSurfaceRef pointer. Use a typed Napi::Buffer so
    // the compiler stores the pointer with the proper pointer-auth context. Attach a
    // finalizer to release the lookup reference once GC collects the buffer.
    auto finalizeSurface = [](Napi::Env /*env*/, IOSurfaceRef surfaceRef) {
        if (surfaceRef) {
            CFRelease(surfaceRef);
        }
    };

    Napi::Buffer<uint8_t> buffer = Napi::Buffer<uint8_t>::New(env, sizeof(IOSurfaceRef));
    *reinterpret_cast<IOSurfaceRef*>(buffer.Data()) = surface;
    buffer.AddFinalizer(finalizeSurface, surface);

    return buffer;
}

/**
 * Check if addon is available
 */
Napi::Value IsAvailable(const Napi::CallbackInfo& info) {
    return Napi::Boolean::New(info.Env(), true);
}

/**
 * Get addon version
 */
Napi::Value GetVersion(const Napi::CallbackInfo& info) {
    return Napi::String::New(info.Env(), ADDON_VERSION);
}

/**
 * Module initialization
 */
Napi::Object Init(Napi::Env env, Napi::Object exports) {
    SharedTextureRef::Init(env, exports);

    exports.Set("importSharedSurfaceById", Napi::Function::New(env, ImportSharedSurfaceById));
    exports.Set("getSurfaceInfoById", Napi::Function::New(env, GetSurfaceInfoById));
    exports.Set("getIOSurfaceBuffer", Napi::Function::New(env, GetIOSurfaceBuffer));
    exports.Set("isAvailable", Napi::Function::New(env, IsAvailable));
    exports.Set("getVersion", Napi::Function::New(env, GetVersion));

    return exports;
}

NODE_API_MODULE(shared_texture_addon, Init)

}  // anonymous namespace
