'use client';
import * as React from 'react';
import { warn } from '@base-ui/utils/warn';
import { useVirtualizerGroupHeader, VirtualizerItemContext } from '../../virtualizer/host';

/**
 * Warns when a list's `<Group>` is rendered inside `<Virtualizer>`, which wraps each group in an
 * element of its own. Development only.
 */
export function useVirtualizedGroupWarning(componentName: string) {
  const virtualGroup = useVirtualizerGroupHeader();
  // Read without `useVirtualizerItem`, which would count a group as an item part.
  const virtualItem = React.useContext(VirtualizerItemContext);
  const isInsideVirtualizer = virtualGroup != null || virtualItem != null;

  React.useEffect(() => {
    if (isInsideVirtualizer) {
      warn(
        `<${componentName}.Group> was rendered inside <Virtualizer>, which ` +
          'wraps each group in its own `role="group"` element. Return only ' +
          `<${componentName}.GroupLabel> from \`renderGroupHeader\`.`,
      );
    }
  }, [componentName, isInsideVirtualizer]);
}
