'use client';
import * as React from 'react';
import { getComputedStyle } from '@floating-ui/utils/dom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { ownerDocument } from '@base-ui/utils/owner';
import { clamp } from '@base-ui/utils/clamp';
import { useDialogRootContext } from '../../dialog/root/DialogRootContext';
import { useDrawerRootContext } from './DrawerRootContext';
import type { DrawerSnapPoint } from './DrawerRootContext';

export interface ResolvedDrawerSnapPoint {
  value: DrawerSnapPoint;
  height: number;
  offset: number;
}

/**
 * Resolves the vertical swipe movement for a snap point, applying square-root damping once the drag
 * overshoots the fully-open edge (`nextOffset < 0`) so the popup resists travelling past it.
 * `inverse` resolves the undamped movement from a damped one.
 */
export function getSnapPointSwipeMovement(
  baseOffset: number,
  movementValue: number,
  inverse?: boolean,
): number {
  const nextOffset = baseOffset + movementValue;
  if (nextOffset >= 0) {
    return movementValue;
  }

  return (inverse ? -(nextOffset * nextOffset) : -Math.sqrt(-nextOffset)) - baseOffset;
}

/**
 * Resolves a snap point to a height clamped to the popup and viewport, or `null` if it is invalid.
 */
function resolveSnapPointHeight(
  snapPoint: DrawerSnapPoint,
  viewportHeight: number,
  rootFontSize: number,
  popupHeight: number,
) {
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return null;
  }

  let value: number;
  let scale = 1;
  if (typeof snapPoint === 'number') {
    value = snapPoint;
    if (snapPoint <= 1) {
      scale = viewportHeight;
    }
  } else {
    const trimmed = snapPoint.trim();
    if (trimmed.endsWith('rem')) {
      scale = rootFontSize;
    } else if (!trimmed.endsWith('px')) {
      return null;
    }
    value = Number.parseFloat(trimmed);
  }

  if (!Number.isFinite(value)) {
    return null;
  }
  return clamp(value * scale, 0, Math.min(popupHeight, viewportHeight));
}

/**
 * Returns the index of the value closest to `target`, or `-1` if `values` is empty.
 */
export function closestSnapPointIndex(values: number[], target: number): number {
  let closestIndex = -1;
  let closestDistance = Infinity;

  for (let index = 0; index < values.length; index += 1) {
    const distance = Math.abs(values[index] - target);
    if (distance < closestDistance) {
      closestDistance = distance;
      closestIndex = index;
    }
  }

  return closestIndex;
}

export function useDrawerSnapPoints() {
  const store = useDialogRootContext();
  const { snapPoints, activeSnapPoint, setActiveSnapPoint, popupHeight } = useDrawerRootContext();
  const viewportElement = store.useField('viewportElement');

  const [viewportHeight, setViewportHeight] = React.useState(0);
  const [rootFontSize, setRootFontSize] = React.useState(16);

  const measureViewportHeight = useStableCallback(() => {
    const doc = ownerDocument(viewportElement);
    const html = doc.documentElement;

    setViewportHeight(viewportElement ? viewportElement.offsetHeight : html.clientHeight);

    const fontSize = parseFloat(getComputedStyle(html).fontSize);
    if (Number.isFinite(fontSize)) {
      setRootFontSize(fontSize);
    }
  });

  useIsoLayoutEffect(() => {
    measureViewportHeight();

    if (!viewportElement || typeof ResizeObserver !== 'function') {
      return undefined;
    }

    const resizeObserver = new ResizeObserver(measureViewportHeight);
    resizeObserver.observe(viewportElement);
    return () => {
      resizeObserver.disconnect();
    };
  }, [measureViewportHeight, viewportElement]);

  const resolvedSnapPoints = React.useMemo<ResolvedDrawerSnapPoint[]>(() => {
    if (!snapPoints || viewportHeight <= 0 || popupHeight <= 0) {
      return [];
    }

    // Work backwards so the last snap point wins when heights are within a pixel.
    return snapPoints
      .reduceRight<ResolvedDrawerSnapPoint[]>((points, value) => {
        const height = resolveSnapPointHeight(value, viewportHeight, rootFontSize, popupHeight);
        if (height !== null && !points.some((point) => Math.abs(point.height - height) <= 1)) {
          points.push({ value, height, offset: popupHeight - height });
        }
        return points;
      }, [])
      .reverse();
  }, [popupHeight, rootFontSize, snapPoints, viewportHeight]);

  const resolvedActiveSnapPoint = React.useMemo(() => {
    if (activeSnapPoint === null) {
      return undefined;
    }

    const exactMatch = resolvedSnapPoints.find((point) => Object.is(point.value, activeSnapPoint));
    if (exactMatch) {
      return exactMatch;
    }

    const height = resolveSnapPointHeight(
      activeSnapPoint,
      viewportHeight,
      rootFontSize,
      popupHeight,
    );
    if (height === null) {
      return undefined;
    }

    return resolvedSnapPoints[
      closestSnapPointIndex(
        resolvedSnapPoints.map((point) => point.height),
        height,
      )
    ];
  }, [activeSnapPoint, popupHeight, resolvedSnapPoints, rootFontSize, viewportHeight]);

  return {
    snapPoints,
    activeSnapPoint,
    setActiveSnapPoint,
    popupHeight,
    resolvedSnapPoints,
    activeSnapPointOffset: resolvedActiveSnapPoint?.offset ?? null,
  };
}
