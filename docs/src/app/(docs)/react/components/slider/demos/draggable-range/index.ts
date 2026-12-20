import { createDemoWithVariants } from 'docs/src/utils/createDemo';
import CssModules from './css-modules';
import Tailwind from './tailwind';

export const DemoSliderDraggableRange = createDemoWithVariants(import.meta.url, {
  CssModules,
  Tailwind,
});
