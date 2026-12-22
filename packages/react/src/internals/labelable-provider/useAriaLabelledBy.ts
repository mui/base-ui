'use client';
import * as React from 'react';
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

  const selector = `label[for=${JSON.stringify(input.id)}]`;
  const parent = input.parentElement;
  // Search nearby first so that large documents stay fast.
  const label =
    parent?.querySelector<HTMLLabelElement>(selector) ||
    parent?.parentElement?.querySelector<HTMLLabelElement>(selector) ||
    (input.getRootNode() as ParentNode).querySelector<HTMLLabelElement>(selector);

  // Another element can share the id. `control` is `null` in detached trees.
  return label && (label.control || input) === input ? label : undefined;
}
