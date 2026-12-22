'use client';
import * as React from 'react';

/**
 * @internal
 */
export const InternalBackdrop = React.forwardRef(function InternalBackdrop(
  props: InternalBackdrop.Props,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  const { cutout, ...otherProps } = props;

  const [clipPath, setClipPath] = React.useState<string | undefined>(undefined);

  // Read the cutout layout in a passive effect, after paint, so opening a
  // modal popup does not force synchronous layout during render. The effect
  // intentionally runs after every commit, matching the previous render-time
  // read frequency, so the cutout keeps tracking the trigger (for example
  // across position updates while the popup is open).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (!cutout) {
      setClipPath(undefined);
      return;
    }
    const rect = cutout.getBoundingClientRect();
    setClipPath(
      `polygon(0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,${rect.left}px ${rect.top}px,${rect.left}px ${rect.bottom}px,${rect.right}px ${rect.bottom}px,${rect.right}px ${rect.top}px,${rect.left}px ${rect.top}px)`,
    );
  });

  return (
    <div
      ref={ref}
      role="presentation"
      // Ensures Floating UI's outside press detection runs, as it considers
      // it an element that existed when the popup rendered.
      data-base-ui-inert=""
      {...otherProps}
      style={{
        position: 'fixed',
        inset: 0,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        clipPath,
      }}
    />
  );
});

export interface InternalBackdropState {}

export interface InternalBackdropProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * The element to cut out of the backdrop.
   * This is useful for allowing certain elements to be interactive while the backdrop is present.
   */
  cutout?: Element | null | undefined;
}

export namespace InternalBackdrop {
  export type State = InternalBackdropState;
  export type Props = InternalBackdropProps;
}
