import { OVERFLOW_EDGE_VARS } from '../scroll-area/constants';

const DISABLE_SCROLLBAR_CLASS_NAME = 'base-ui-disable-scrollbar';

export const SCROLL_AREA_CONTENT_CLASS_NAME = 'base-ui-scroll-area-content';

// `::-webkit-scrollbar` is limited to browsers without `scrollbar-width` support. In WebKit,
// an element styled by that pseudo-element restyles its entire subtree whenever one of its
// inherited custom properties changes, such as the Scroll Area overflow variables.
const DISABLE_SCROLLBAR_STYLES = `.${DISABLE_SCROLLBAR_CLASS_NAME}{scrollbar-width:none}@supports not (scrollbar-width:none){.${DISABLE_SCROLLBAR_CLASS_NAME}::-webkit-scrollbar{display:none}}`;

// `<ScrollArea.Viewport>` can't register its overflow variables as non-inheriting in WebKit,
// so each scroll update would restyle every element in the scroll area. Declaring them on
// `<ScrollArea.Content>` ends the inheritance there, and `0px` matches the registered initial
// value other engines resolve to. The query mirrors `platform.engine.webkit`, and the layer
// lets any unlayered declaration (such as `inherit`) override the default.
const SCROLL_AREA_CONTENT_STYLES = `@supports (-webkit-backdrop-filter:none){@layer{.${SCROLL_AREA_CONTENT_CLASS_NAME}{${OVERFLOW_EDGE_VARS.map((name) => `${name}:0px`).join(';')}}}}`;

export const styleDisableScrollbar = {
  className: DISABLE_SCROLLBAR_CLASS_NAME,
  getElement(nonce?: string) {
    return (
      <style nonce={nonce} href={DISABLE_SCROLLBAR_CLASS_NAME} precedence="base-ui:low">
        {DISABLE_SCROLLBAR_STYLES + SCROLL_AREA_CONTENT_STYLES}
      </style>
    );
  },
};
