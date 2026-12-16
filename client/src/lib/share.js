/** Copies the permalink of a post; falls back to showing it in a toast. */
export function copyPostLink(id, toast) {
  const url = `${window.location.origin}/posts/${id}`;
  if (!navigator.clipboard) return toast(url);
  navigator.clipboard.writeText(url).then(
    () => toast.success('Link copied to clipboard'),
    () => toast(url),
  );
}
