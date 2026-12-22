export * from '@base-ui/utils/testUtils';
export { advanceReactClock } from './advanceReactClock';
export { pasteText } from './clipboard';
export { createFormDataSpy } from './formData';
export { createRenderer } from './createRenderer';
export { createDOMRect, setElementClientHeight, setElementScrollState } from './layoutMocks';
export { mergeRefs } from './mergeRefs';
export { mockResizeObserver } from './mockResizeObserver';
export { mockRuntimeLocale } from './mockRuntimeLocale';
export {
  enterWithMouse,
  firePointer,
  fireTouch,
  hoverItem,
  moveMouse,
  pressWithScreenReader,
  pressWithTouch,
  tapWithTouch,
} from './pointer';
export { resetBrowserPointer } from './resetBrowserPointer';
export { isScrollLocked } from './scrollLock';
export { useTestInteractions } from './useTestInteractions';
export {
  TestListItem,
  TestGroupLabel,
  TestVirtualizedList,
  createItems as createVirtualizerItems,
  renderItem as renderVirtualizerItem,
  renderItemOf as renderVirtualizerItemOf,
  type TestItem as VirtualizerTestItem,
  type TestVirtualizedListProps,
} from './virtualizerHosts';
export * from './wait';
export { waitForPositioned } from './waitForPositioned';

// Shared suites
export { describeConformance } from './describeConformance';
export { detachedTriggersConformanceTests } from './detachedTriggersConformanceTests';
export { dialogPopupKeyTests } from './dialogPopupKeyTests';
export { dialogRootSharedTests } from './dialogRootSharedTests';
export { fieldControlConformanceTests } from './fieldControlConformanceTests';
export { hiddenInputSizeTests } from './hiddenInputSizeTests';
export { filterablePopupConformanceTests } from './filterablePopupConformanceTests';
export { hiddenInputTypeTests } from './hiddenInputTypeTests';
export { popupConformanceTests } from './popupConformanceTests';
export type { PopupTestConfig } from './popupConformanceTests';
export { popupDismissConformanceTests } from './popupDismissConformanceTests';
export { popupFocusConformanceTests } from './popupFocusConformanceTests';
export { popupListConformanceTests } from './popupListConformanceTests';
export { portalConformanceTests } from './portalConformanceTests';
export { arrowConformanceTests } from './arrowConformanceTests';
export { positionerConformanceTests } from './positionerConformanceTests';
export { viewportConformanceTests } from './viewportConformanceTests';

// Temporal
export { describeGregorianAdapter } from './describeGregorianAdapter';
