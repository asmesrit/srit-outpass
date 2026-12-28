/** Opens a page of the app with a full load, which forgets every remembered page. */
export function openWithFullLoad(path: string): void {
  window.location.href = new URL(path, window.location.origin).href;
}
