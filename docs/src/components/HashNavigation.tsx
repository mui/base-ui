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
  if (target?.matches('.AccordionItem > .AccordionTrigger')) {
    (target.parentElement as HTMLDetailsElement).open = true;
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

      // Hash links bypass the Next.js router, which ignores history entries without its own state:
      // going back to one from another page would change the URL but not the page. Passing the URL
      // makes the router store its state in the entry; without it, going back reloads the page.
      if (window.history.state === null && window.location.pathname === pathname) {
        window.history.replaceState(null, '', window.location.href);
      }
    });

    return () => {
      removeListener();
      setCanGoBack(false);
    };
  }, [pathname]);

  // React 18, which CI also tests against, renders a bare `<CanGoBackContext>` as a consumer.
  return <CanGoBackContext.Provider value={canGoBack}>{children}</CanGoBackContext.Provider>;
}
