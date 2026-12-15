import { useEffect, useRef, useState } from "react";

type ThumbnailProps = { src: string; alt: string };

// Share one observer per scrollable grid, and keep loaded images when scrolling back.
const observers = new WeakMap<Element, IntersectionObserver>();
const onVisible = new WeakMap<Element, () => void>();

function gridObserver(root: Element) {
  let observer = observers.get(root);
  if (!observer) {
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) onVisible.get(entry.target)?.();
      }
    }, { root, rootMargin: "110px 0px" });
    observers.set(root, observer);
  }
  return observer;
}

export function SkinThumbnail({ src, alt }: ThumbnailProps) {
  const ref = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const image = ref.current;
    const root = image?.closest(".skin-grid, .ranking-skin-grid");
    if (!image || !root || ready) return;
    const observer = gridObserver(root);
    onVisible.set(image, () => setReady(true));
    observer.observe(image);
    return () => {
      observer.unobserve(image);
      onVisible.delete(image);
    };
  }, [ready]);

  return <img ref={ref} decoding="async" src={ready ? src : undefined} alt={alt} />;
}
