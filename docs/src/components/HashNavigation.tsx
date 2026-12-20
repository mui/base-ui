'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { addEventListener } from '@base-ui/utils/addEventListener';

const CanGoBackContext = React.createContext(false);

/** Whether the last navigation stayed on the page, so going back does too. */
export function useCanGoBack() {
  return React.useContext(CanGoBackContext);
}

// Chrome opens a <details> when the URL hash matches the `id` of its <summary>, but Safari and
// Firefox don't.
function openTargetAccordionItem() {
  const target = document.getElementById(window.location.hash.slice(1));
  const item = target?.matches('summary') ? target.closest('details') : null;
  if (item) {
    item.open = true;
  }
}

/** Handles hash navigation for every accordion item and additional type on the page. */
export function HashNavigationProvider({ children }: { children: React.ReactNode }) {
  const [canGoBack, setCanGoBack] = React.useState(false);
  const pathname = usePathname();

  React.useEffect(() => {
    openTargetAccordionItem();

    const removeListener = addEventListener(window, 'hashchange', () => {
      openTargetAccordionItem();
      setCanGoBack(true);
    });

    return () => {
      removeListener();
      setCanGoBack(false);
    };
  }, [pathname]);

  return <CanGoBackContext.Provider value={canGoBack}>{children}</CanGoBackContext.Provider>;
}
