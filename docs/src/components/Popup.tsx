import * as React from 'react';
import clsx from 'clsx';
import './Popup.css';

// `forwardRef` because Base UI passes its ref through `render`, and React 18 drops refs on function
// components.
export const Popup = React.forwardRef<HTMLDivElement, React.ComponentProps<'div'>>(function Popup(
  { className, ...props },
  ref,
) {
  return <div ref={ref} className={clsx('Popup', className)} {...props} />;
});
