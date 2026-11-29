export function isViewTransitionActive(doc: Document) {
  if (doc.activeViewTransition) {
    return true;
  }
  try {
    return doc.documentElement.matches(':active-view-transition');
  } catch {
    return false;
  }
}
