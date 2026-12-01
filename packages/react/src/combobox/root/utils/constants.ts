export const NO_ACTIVE_VALUE = Symbol('none');
export const INITIAL_LAST_HIGHLIGHT: { value: any; index: number; query: string } = {
  value: NO_ACTIVE_VALUE,
  index: -1,
  query: '',
} as const;
