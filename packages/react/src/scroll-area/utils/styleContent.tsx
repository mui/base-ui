import { OVERFLOW_EDGE_VARS } from '../constants';

const CONTENT_CLASS_NAME = 'base-ui-scroll-area-content';

export const styleContent = {
  className: CONTENT_CLASS_NAME,
  getElement(nonce?: string) {
    // `<ScrollArea.Viewport>` can't register its overflow variables as non-inheriting in WebKit,
    // so each scroll update would restyle every element in the scroll area. Declaring them on
    // `<ScrollArea.Content>` ends the inheritance there, and `0px` matches the registered
    // initial value other engines resolve to. The query mirrors `platform.engine.webkit`, and
    // the layer lets any unlayered declaration (such as `inherit`) override the default.
    return (
      <style nonce={nonce} href={CONTENT_CLASS_NAME} precedence="base-ui:low">
        {`@supports (-webkit-backdrop-filter:none){@layer{.${CONTENT_CLASS_NAME}{${OVERFLOW_EDGE_VARS.map((name) => `${name}:0px`).join(';')}}}}`}
      </style>
    );
  },
};
