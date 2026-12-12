/**
 * Copies text, and says honestly whether it worked. Browsers can refuse the modern clipboard
 * (a blocked permission, an in-app browser, a page that isn't focused) or never answer, so
 * there's an older route behind it.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await Promise.race([
      navigator.clipboard.writeText(text),
      new Promise((_, reject) => setTimeout(() => reject(new Error('CLIPBOARD_TIMEOUT')), 800)),
    ]);
    return true;
  } catch {
    return copyTheOldWay(text);
  }
}

/** Puts the text into the browser's own copy event, so focus never leaves an open sheet. */
function copyTheOldWay(text: string): boolean {
  let copied = false;
  const onCopy = (e: ClipboardEvent) => {
    if (!e.clipboardData) return;
    e.clipboardData.setData('text/plain', text);
    e.preventDefault();
    e.stopImmediatePropagation();
    copied = true;
  };
  // Safari only copies when something is selected.
  const span = document.createElement('span');
  span.textContent = text;
  span.setAttribute('aria-hidden', 'true');
  span.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;white-space:pre;user-select:text;-webkit-user-select:text';
  document.body.append(span);
  window.getSelection()?.selectAllChildren(span);
  document.addEventListener('copy', onCopy, true);
  try {
    return document.execCommand('copy') && copied;
  } catch {
    return false;
  } finally {
    document.removeEventListener('copy', onCopy, true);
    window.getSelection()?.removeAllRanges();
    span.remove();
  }
}
