import * as React from 'react';
import { useTreeRootContext } from '../../src/tree/root/TreeRootContext';
import type { TreeStore } from '../../src/tree/store/TreeStore';

/** Lets a test drive the store directly, as jsdom has no layout, scroll or IntersectionObserver. */
export function TreeStoreTap(props: { storeRef: React.RefObject<TreeStore | null> }) {
  const store = useTreeRootContext();
  React.useEffect(() => {
    props.storeRef.current = store;
    return () => {
      props.storeRef.current = null;
    };
  }, [store, props.storeRef]);
  return null;
}
