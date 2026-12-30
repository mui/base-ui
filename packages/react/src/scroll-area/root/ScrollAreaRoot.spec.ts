import type { HiddenState } from '@base-ui/react/scroll-area';
import { expectType } from '#test-utils';

declare const hiddenState: HiddenState;
expectType<boolean, typeof hiddenState.corner>(hiddenState.corner);
