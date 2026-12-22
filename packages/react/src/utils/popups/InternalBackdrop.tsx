import * as React from 'react';

/**
 * @internal
 */
export const InternalBackdrop = React.forwardRef(function InternalBackdrop(
  props: InternalBackdrop.Props,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  return (
    <div
      ref={ref}
      role="presentation"
      // Tells the outside press detection of popups that were already open that this isn't a
      // third-party element.
      data-base-ui-inert=""
      {...props}
      style={{
        position: 'fixed',
        inset: 0,
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    />
  );
});

export interface InternalBackdropState {}

export interface InternalBackdropProps extends React.HTMLAttributes<HTMLDivElement> {}

export namespace InternalBackdrop {
  export type State = InternalBackdropState;
  export type Props = InternalBackdropProps;
}
