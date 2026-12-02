const DISABLE_SCROLLBAR_CLASS_NAME = 'base-ui-disable-scrollbar';

export const styleDisableScrollbar = {
  className: DISABLE_SCROLLBAR_CLASS_NAME,
  // `::-webkit-scrollbar` is limited to browsers without `scrollbar-width` support. In WebKit,
  // an element styled by that pseudo-element restyles its entire subtree whenever one of its
  // inherited custom properties changes, such as the Scroll Area overflow variables.
  css: `.${DISABLE_SCROLLBAR_CLASS_NAME}{scrollbar-width:none}@supports not (scrollbar-width:none){.${DISABLE_SCROLLBAR_CLASS_NAME}::-webkit-scrollbar{display:none}}`,
  getElement(nonce?: string) {
    return (
      <style nonce={nonce} href={DISABLE_SCROLLBAR_CLASS_NAME} precedence="base-ui:low">
        {styleDisableScrollbar.css}
      </style>
    );
  },
};
