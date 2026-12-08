'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { platform } from '@base-ui/utils/platform';
import { visuallyHidden } from '@base-ui/utils/visuallyHidden';

/**
 * @internal
 */
export const FocusGuard = React.forwardRef(function FocusGuard(
  props: React.ComponentPropsWithoutRef<'span'>,
  ref: React.ForwardedRef<HTMLSpanElement>,
) {
  const [role, setRole] = React.useState<'button' | undefined>();

  useIsoLayoutEffect(() => {
    // Unlike NVDA and JAWS, VoiceOver's virtual cursor triggers `onFocus` as
    // it moves — but only on focusable/role-button elements through WebKit's
    // NSAccessibility path. Setting `role="button"` lets the focus trap catch
    // the cursor.
    if (platform.screenReader.voiceOver && platform.engine.webkit) {
      setRole('button');
    }
  }, []);

  // A guard that is not a tab stop only stays mounted so other guards can forward focus to it.
  // Keep it out of the VoiceOver cursor's reach, or landing on it would run its handler.
  const announcedRole = props.tabIndex === -1 ? undefined : role;

  return (
    <span
      tabIndex={0}
      {...props}
      ref={ref}
      style={visuallyHidden}
      aria-hidden={announcedRole ? undefined : true}
      // Role is only for VoiceOver
      role={announcedRole}
      data-base-ui-focus-guard=""
    />
  );
});
