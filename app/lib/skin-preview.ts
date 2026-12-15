import previewIds from "@/generated/skin-previews.json";
import type { Chroma, Skin } from "@/types/valorant";

const cached = new Set(previewIds);

// Only the first variant is bundled. Preserve the chosen color for other variants.
export function skinPreview(skin: Skin, chroma: Chroma | undefined = skin.chromas[0]) {
  if (cached.has(skin.id) && chroma?.id === skin.chromas[0]?.id) {
    return "/skins/" + skin.id + ".webp";
  }
  return chroma?.render ?? skin.icon;
}
