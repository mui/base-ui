'use client';
import * as React from 'react';
import { ownerWindow } from '@base-ui/utils/owner';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useBaseUiId } from '../useBaseUiId';

let labelCount = 0;

/**
 * @param labelSourceId The `id` set by the consumer, not a generated one. Without it, only wrapping
 * and adjacent labels are found.
 */
export function useAriaLabelledBy(
  explicitAriaLabelledBy: string | undefined,
  labelId: string | undefined,
  labelSourceRef: React.RefObject<HTMLElement | null>,
  enableFallback = true,
  labelSourceId?: string,
  ariaLabel?: string,
) {
  const [fallbackAriaLabelledBy, setFallbackAriaLabelledBy] = React.useState<string | undefined>();
  const labelRef = React.useRef<HTMLLabelElement | undefined>(undefined);

  const generatedLabelId = useBaseUiId();
  // A non-blank `aria-label` wins over any associated label, as it does on native inputs.
  const hasAriaLabel = Boolean(ariaLabel?.trim());
  const implicitLabelId = hasAriaLabel ? undefined : labelId;
  const ariaLabelledBy = explicitAriaLabelledBy ?? implicitLabelId ?? fallbackAriaLabelledBy;

  // Fallback for <span> controls labelled by wrapping/sibling native <label>.
  // Run after every commit so DOM association changes (e.g. label mount/unmount)
  // are reflected even when props/state deps are unchanged.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => {
    const label =
      explicitAriaLabelledBy || labelId || hasAriaLabel || !enableFallback
        ? undefined
        : findAssociatedLabel(labelSourceRef.current, labelRef.current, Boolean(labelSourceId));
    labelRef.current = label;

    if (label && !label.id && generatedLabelId) {
      // The label keeps this id when it moves to another control, so each one must be unique.
      labelCount += 1;
      label.id = `${generatedLabelId}-${labelCount}`;
    }

    const nextAriaLabelledBy = label?.id || undefined;
    if (fallbackAriaLabelledBy !== nextAriaLabelledBy) {
      setFallbackAriaLabelledBy(nextAriaLabelledBy);
    }
  });

  return ariaLabelledBy;
}

// Avoids `input.labels`, which is slow in Chromium and can be stale in WebKit.
function findAssociatedLabel(
  input: HTMLElement | null,
  previousLabel: HTMLLabelElement | undefined,
  hasExplicitId: boolean,
) {
  if (!input) {
    return undefined;
  }

  const wrapping = input.closest('label');
  // A wrapping label can point at another control. If its `for` matches nothing, it still names this one.
  if (wrapping && (!wrapping.htmlFor || wrapping.htmlFor === input.id || !wrapping.control)) {
    return wrapping;
  }

  if (!input.id) {
    return undefined;
  }

  const next = input.nextElementSibling as HTMLLabelElement | null;
  if (next && next.htmlFor === input.id) {
    return next;
  }

  // Skip the search while the last label still applies.
  if (previousLabel?.control === input) {
    return previousLabel;
  }

  // A label can't know a generated id, so don't search the document for one on every commit.
  if (!hasExplicitId) {
    return undefined;
  }

  const label = getLabelsByFor(input).get(input.id);

  // Another element can share the id. `control` is `null` in detached trees.
  return label && (label.control || input) === input ? label : undefined;
}

const labelCaches = new WeakMap<
  ParentNode,
  { observer: MutationObserver; labels?: Map<string, HTMLLabelElement> | undefined }
>();

// Share a single scan across layout effects, including when none of the ids have labels.
function getLabelsByFor(input: HTMLElement) {
  const root = input.getRootNode() as ParentNode;
  let cache = labelCaches.get(root);
  if (!cache) {
    const win = ownerWindow(input);
    const observer = new win.MutationObserver(clear);

    function clear() {
      observer.disconnect();
      labelCaches.delete(root);
    }

    observer.observe(root, { subtree: true, childList: true, attributeFilter: ['for'] });
    win.queueMicrotask(clear);
    cache = { observer };
    labelCaches.set(root, cache);
  }

  // Another synchronous commit can change the labels before the observer callback runs.
  if (!cache.labels || cache.observer.takeRecords().length) {
    const labels = new Map<string, HTMLLabelElement>();
    root.querySelectorAll<HTMLLabelElement>('label[for]').forEach((label) => {
      if (!labels.has(label.htmlFor)) {
        labels.set(label.htmlFor, label);
      }
    });
    cache.labels = labels;
  }
  return cache.labels;
}
