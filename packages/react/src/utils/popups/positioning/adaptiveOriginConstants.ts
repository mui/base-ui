import type { AdaptiveOrigin } from './types';

export function selectAdaptiveOrigin(state: { adaptiveOrigin: AdaptiveOrigin | undefined }) {
  return state.adaptiveOrigin;
}
