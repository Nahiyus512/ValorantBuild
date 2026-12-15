const cache = new Map<string, Promise<string>>();

async function readAsset(src: string): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(src, {
        cache: attempt ? "reload" : "force-cache",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!blob.size) throw new Error();
      if (!src.endsWith(".ttf")) {
        const bitmap = await createImageBitmap(blob);
        bitmap.close();
      }
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      if (attempt) throw new Error("资源加载失败，请检查网络后重试：" + src);
    }
  }
  throw new Error("资源读取失败");
}

export function asDataUrl(src: string): Promise<string> {
  const hit = cache.get(src);
  if (hit) return hit;
  const pending = readAsset(src).catch(error => {
    cache.delete(src);
    throw error;
  });
  if (cache.size >= 48) cache.delete(cache.keys().next().value!);
  cache.set(src, pending);
  return pending;
}

export async function embedCloneImages(clone: ParentNode): Promise<void> {
  const queue = Array.from(clone.querySelectorAll("img"));
  async function worker() {
    while (queue.length) {
      const image = queue.pop()!;
      const src = image.src;
      image.removeAttribute("srcset");
      image.loading = "eager";
      image.src = await asDataUrl(src);
    }
  }
  await Promise.all(Array.from({ length: Math.min(queue.length, 8) }, worker));
}

export function collectPageCss(): string {
  return Array.from(document.styleSheets)
    .flatMap(sheet => {
      try {
        return Array.from(sheet.cssRules)
          .filter(rule => !rule.cssText.startsWith("@font-face"))
          .map(rule => rule.cssText);
      } catch {
        return [];
      }
    })
    .join("\n")
    .replaceAll("url(/", `url(${window.location.origin}/`);
}

export async function renderShareImage(
  element: HTMLElement,
  width: number,
  height: number,
): Promise<Blob> {
  const fontDataUrl = await asDataUrl("/fonts/NotoSansSC-subset.ttf");
  const fontFace = `@font-face{font-family:"Noto Sans SC";src:url(${fontDataUrl}) format("truetype");font-weight:900;font-style:normal;font-display:swap;}`;
  const css = collectPageCss();
  const markup = new XMLSerializer()
    .serializeToString(element)
    .replaceAll("url(/", `url(${window.location.origin}/`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>${fontFace}\n${css}</style>${markup}</div></foreignObject></svg>`;

  const image = new Image();
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("图片渲染失败"));
    image.src = url;
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("画布创建失败");
  context.drawImage(image, 0, 0);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("图片编码失败")), "image/jpeg", 0.92);
  });
}
