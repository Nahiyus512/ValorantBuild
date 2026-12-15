import { createHash } from "node:crypto";
import fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

function mediaPath(url) {
  const id = createHash("sha256").update(url).digest("hex").slice(0, 24);
  return "/media/" + id + ".png";
}

async function download(url, file) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const image = Buffer.from(await response.arrayBuffer());
      if (image.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
          image.toString("ascii", -8 + image.length, image.length - 4) !== "IEND") {
        throw new Error("Invalid PNG");
      }
      fs.writeFileSync(file + ".part", image);
      fs.renameSync(file + ".part", file);
      return;
    } catch (error) {
      if (attempt === 2) throw new Error("图片同步失败 " + url, { cause: error });
      await delay(1000 * (attempt + 1));
    }
  }
}

// Prepare both catalogs in memory. Publish only when all referenced files exist.
export async function localizeMedia(...catalogs) {
  fs.mkdirSync("public/media", { recursive: true });
  const missing = new Map();
  const json = catalogs.map(catalog => JSON.stringify(catalog, (_, value) => {
    if (typeof value !== "string" || !/^https?:\/\//.test(value)) return value;
    if (new URL(value).origin !== "https://media.valorant-api.com") {
      throw new Error("未知素材来源 " + value);
    }
    const path = mediaPath(value);
    if (!fs.existsSync("public" + path)) missing.set(value, "public" + path);
    return path;
  }));
  const queue = Array.from(missing);
  async function worker() {
    while (queue.length) await download(...queue.pop());
  }
  await Promise.all(Array.from({ length: Math.min(missing.size, 6) }, worker));
  console.log("新增本地图片 " + missing.size);
  return json;
}
