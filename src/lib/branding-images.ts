import { get, set, del, createStore } from "idb-keyval";
import { IMAGE_PREFIX, IMAGE_LIMITS, imageDimensions, brandingImageKey, ownsBrandingImage, isDisplayImage, type BrandingKind } from "@/lib/rules/branding";
import { t } from "@/i18n";

// Created lazily: importing this module during SSR never opens IndexedDB.
let store: ReturnType<typeof createStore> | undefined;
const imageStore = () => (store ??= createStore("ssms-school-branding", "images"));

export async function compressBrandingImage(file: File, kind: BrandingKind): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type)) throw new Error(t.tenant.invalidImage);
  if (file.size > 20 * 1024 * 1024) throw new Error(t.tenant.imageTooLarge);
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const dimensions = imageDimensions(image.naturalWidth, image.naturalHeight, IMAGE_LIMITS[kind]);
    const canvas = document.createElement("canvas");
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(t.tenant.imageFailed);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.8);
  } catch {
    throw new Error(t.tenant.imageFailed);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export async function saveBrandingImage(schoolId: string, kind: BrandingKind, value: string): Promise<string> {
  if (!value || !value.startsWith("data:image/")) return value;
  const key = brandingImageKey(schoolId, kind, crypto.randomUUID());
  await set(key, value, imageStore());
  return key;
}

export async function resolveBrandingImage(schoolId: string, kind: BrandingKind, reference: string): Promise<string> {
  if (!reference.startsWith(IMAGE_PREFIX)) return isDisplayImage(reference) ? reference : "";
  if (!ownsBrandingImage(reference, schoolId, kind)) return "";
  const value = await get<unknown>(reference, imageStore());
  return typeof value === "string" && isDisplayImage(value) ? value : "";
}

export async function removeBrandingImage(schoolId: string, kind: BrandingKind, reference: string): Promise<void> {
  if (ownsBrandingImage(reference, schoolId, kind)) await del(reference, imageStore());
}