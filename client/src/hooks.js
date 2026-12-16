import { useEffect, useRef, useState } from 'react';

/** Calls `onLoadMore` when the returned ref's element scrolls near the viewport. */
export function useInfiniteScroll(onLoadMore, { enabled, version }) {
  const ref = useRef(null);
  const callback = useRef(onLoadMore);
  useEffect(() => {
    callback.current = onLoadMore;
  });
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return undefined;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && callback.current(), {
      rootMargin: '600px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
    // `version` re-arms the observer after each page so a short page keeps loading.
  }, [enabled, version]);
  return ref;
}

/** Closes popovers on outside click or Escape. */
export function useDismiss(open, onDismiss) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => ref.current && !ref.current.contains(e.target) && onDismiss();
    const onKey = (e) => e.key === 'Escape' && onDismiss();
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onDismiss]);
  return ref;
}

export function useDebounced(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/** Object URL for a local File (image previews), revoked automatically. */
export function useObjectUrl(file) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return undefined;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}
