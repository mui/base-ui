/**
 * Registers custom properties that are not inherited, which reduces style recalculation cost
 * when they change on an element with a deep subtree.
 * See https://motion.dev/blog/web-animation-performance-tier-list
 * under the "Improving CSS variable performance" section.
 */
export function registerCssProperties(properties: string[][]) {
  if (typeof CSS !== 'undefined' && 'registerProperty' in CSS) {
    properties.forEach(([name, syntax, initialValue]) => {
      try {
        CSS.registerProperty({ name, syntax, inherits: false, initialValue });
      } catch {
        /* ignore already-registered */
      }
    });
  }
}
