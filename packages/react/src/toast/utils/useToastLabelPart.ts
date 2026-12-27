'use client';
import type * as React from 'react';
import { useId } from '@base-ui/utils/useId';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { useRenderElement } from '../../internals/useRenderElement';
import { useToastRootContext } from '../root/ToastRootContext';
import type { ToastTitleProps } from '../title/ToastTitle';
import type { ToastDescriptionProps } from '../description/ToastDescription';
import { hasRenderableChildren } from './isRenderableNode';

/**
 * Shared implementation of `Toast.Title` and `Toast.Description`, which only differ by the rendered
 * tag, the fallback content, and which id setter they register with.
 *
 * Mounts the evaluated label element only when it carries renderable content (so a `render` prop's
 * own children count, while a childless styling-only `render` stays conditional), registering the
 * generated id with the root while the part renders.
 */
export function useToastLabelPart<RenderedElement extends HTMLElement>(
  componentProps: ToastTitleProps | ToastDescriptionProps,
  forwardedRef: React.ForwardedRef<RenderedElement>,
  tag: 'h2' | 'p',
): React.ReactElement | null {
  const {
    render,
    className,
    style,
    id: idProp,
    children: childrenProp,
    ...elementProps
  } = componentProps;

  const { toast, setTitleId, setDescriptionId } = useToastRootContext();

  const isTitle = tag === 'h2';
  const setId = isTitle ? setTitleId : setDescriptionId;
  const children = childrenProp ?? (isTitle ? toast.title : toast.description);

  const defaultId = useId(idProp);
  const id = resolveRenderedId(componentProps, defaultId) || undefined;

  const element = useRenderElement(tag, componentProps, {
    ref: forwardedRef,
    state: { type: toast.type },
    props: { ...elementProps, id, children },
  });

  const shouldRender = hasRenderableChildren(element);

  useIsoLayoutEffect(() => {
    // An id-less part releases only its own id, in the cleanup of its previous id.
    if (!shouldRender || id === undefined) {
      return undefined;
    }

    setId(id);
    return () => {
      setId((currentId) => (currentId === id ? undefined : currentId));
    };
  }, [shouldRender, id, setId]);

  return shouldRender ? element : null;
}
