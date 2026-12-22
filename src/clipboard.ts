/** Copy one generated receipt PNG as a single clipboard item. */
export function copyReceiptPng(
  dataUrl: string,
  clipboard: Pick<Clipboard,'write'> | undefined = navigator.clipboard,
  ClipboardImage: typeof ClipboardItem | undefined = globalThis.ClipboardItem,
): Promise<void> {
  if (!clipboard || typeof clipboard.write !== 'function' || !ClipboardImage) {
    return Promise.reject(new Error('Image clipboard is unavailable.'));
  }
  const prefix='data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) return Promise.reject(new Error('Not a PNG image.'));
  try {
    const bytes=Uint8Array.from(atob(dataUrl.slice(prefix.length)),c=>c.charCodeAt(0));
    const png=new Blob([bytes],{type:'image/png'});
    // Invoke write immediately while the tap's user activation is still valid in Safari.
    // Only one item, with one MIME representation, is placed on the clipboard.
    return clipboard.write([new ClipboardImage({'image/png':png})]);
  } catch (error) {
    return Promise.reject(error);
  }
}
