/**
 * Whether Base UI's scroll lock is active on the given document.
 */
export function isScrollLocked(doc: Document = document) {
  return doc.documentElement.style.overflow === 'hidden' || doc.body.style.overflow === 'hidden';
}
