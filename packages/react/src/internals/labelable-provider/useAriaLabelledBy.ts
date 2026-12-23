'use client';
import * as React from 'react';
import { ownerWindow } from '@base-ui/utils/owner';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useBaseUiId } from '../useBaseUiId';

let labelCount = 0;

/**
 * @param labelSourceId The control's `id`, if the consumer can know it because they set it or can
 * read it from a ref. Without it, only wrapping and adjacent labels are found.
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
        : findAssociatedLabel(labelSourceRef.current, Boolean(labelSourceId));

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
function findAssociatedLabel(input: HTMLElement | null, hasKnownId: boolean) {
  if (!input) {
    return undefined;
  }

  const wrapping = input.closest('label');
  // A direct parent can point at another control. If its `for` matches nothing, it still names this
  // one.
  if (
    wrapping &&
    wrapping === input.parentElement &&
    (!wrapping.htmlFor || wrapping.htmlFor === input.id || !wrapping.control)
  ) {
    return wrapping;
  }

  const next = input.nextElementSibling as HTMLLabelElement | null;
  if (input.id && next?.htmlFor === input.id) {
    return next;
  }

  // A label further out can wrap a whole group, so it only names the control it belongs to.
  if (wrapping?.control === input) {
    return wrapping;
  }

  // A label can't point at an id its consumer doesn't know, so don't search the document for one on
  // every commit.
  if (!hasKnownId || !input.id) {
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
