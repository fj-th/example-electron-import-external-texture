/**
 * Shared Texture Native Addon
 *
 * Provides N-API bindings for IOSurface/mach port handling on macOS.
 */

/**
 * Surface metadata received from the texture producer
 */
export interface SurfaceMetadata {
  /** Surface width in pixels */
  width: number;
  /** Surface height in pixels */
  height: number;
  /** Pixel format code (fourcc) */
  pixelFormat: number;
  /** Bytes per row */
  bytesPerRow: number;
  /** Unique surface ID */
  surfaceId: number;
}

/**
 * Shared texture handle returned after importing a surface
 */
export interface SharedTextureHandle {
  /** The imported IOSurface reference */
  surface: unknown;
  /** Surface width in pixels */
  width: number;
  /** Surface height in pixels */
  height: number;
  /** Pixel format code */
  pixelFormat: number;
  /** Whether the surface is still valid */
  isValid: boolean;
  /** Release the surface handle */
  release(): void;
}

/**
 * Import an IOSurface referenced by its global surface ID.
 *
 * @param surfaceId - Global IOSurface ID from the producer metadata
 * @returns SharedTextureHandle for the imported surface
 */
export function importSharedSurfaceById(surfaceId: number): SharedTextureHandle;

/**
 * Get metadata for an IOSurface using its global surface ID without importing.
 *
 * @param surfaceId - Global IOSurface ID emitted by the producer
 * @returns Surface metadata or null if the lookup fails
 */
export function getSurfaceInfoById(surfaceId: number): SurfaceMetadata | null;

/**
 * Get IOSurface as a Buffer for Electron's sharedTexture API
 * The buffer contains the IOSurfaceRef pointer for use with
 * sharedTexture.importSharedTexture({ handle: { ioSurface: buffer } })
 *
 * @param surfaceId - Global IOSurface ID emitted by the producer
 * @returns Buffer containing the IOSurfaceRef pointer
 */
export function getIOSurfaceBuffer(surfaceId: number): Buffer;

/**
 * Check if the addon is properly loaded and functional
 */
export function isAvailable(): boolean;

/**
 * Get the addon version
 */
export function getVersion(): string;
