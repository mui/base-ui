import { styleDisableScrollbar } from '../../utils/styles';
import { OVERFLOW_EDGE_VARS } from '../constants';

const CONTENT_CLASS_NAME = 'base-ui-scroll-area-content';

// `<ScrollArea.Viewport>` can't register its overflow variables as non-inheriting in WebKit,
// so each scroll update would restyle every element in the scroll area. Declaring them on
// `<ScrollArea.Content>` ends the inheritance there, and `0px` matches the registered initial
// value other engines resolve to. The query mirrors `platform.engine.webkit`, and the layer
// lets any unlayered declaration (such as `inherit`) override the default.
const CONTENT_CSS = `@supports (-webkit-backdrop-filter:none){@layer{.${CONTENT_CLASS_NAME}{${OVERFLOW_EDGE_VARS.map((name) => `${name}:0px`).join(';')}}}}`;

/**
 * The Scroll Area stylesheet: the shared scrollbar-hiding rule for the viewport, plus the
 * content defaults. It has its own identity so that other components using the shared rule
 * don't ship the Scroll Area defaults.
 */
export const styleScrollArea = {
  contentClassName: CONTENT_CLASS_NAME,
  getElement(nonce?: string) {
    return (
      <style nonce={nonce} href="base-ui-scroll-area" precedence="base-ui:low">
        {styleDisableScrollbar.css + CONTENT_CSS}
      </style>
    );
  },
};
