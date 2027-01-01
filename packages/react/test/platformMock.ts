import type * as PlatformModule from '@base-ui/utils/platform';

type Platform = typeof PlatformModule.platform;

export type PlatformOverrides = { [Group in keyof Platform]?: Partial<Platform[Group]> };

const appleOverride: { value: boolean | undefined } = { value: undefined };

/**
 * Overrides `platform.os.apple` in a test file that mocks `@base-ui/utils/platform` with
 * `mockPlatform`. `undefined` restores the real value.
 */
export function setApplePlatform(apple: boolean | undefined) {
  appleOverride.value = apple;
}

/**
 * A `vi.mock` factory for `@base-ui/utils/platform` that lets `setApplePlatform` change
 * `platform.os.apple`, and optionally pins other flags. Vitest hoists `vi.mock` above the static
 * imports, so the factory has to import this file itself:
 *
 * ```ts
 * vi.mock('@base-ui/utils/platform', async (importOriginal) =>
 *   (await import('../../../test/platformMock')).mockPlatform(importOriginal, {
 *     engine: { webkit: true },
 *   }),
 * );
 * ```
 */
export async function mockPlatform(
  importOriginal: () => Promise<unknown>,
  overrides: PlatformOverrides = {},
) {
  const actual = (await importOriginal()) as typeof PlatformModule;
  const platform: Record<string, object> = { ...actual.platform };
  for (const group of Object.keys(overrides) as (keyof Platform)[]) {
    platform[group] = { ...actual.platform[group], ...overrides[group] };
  }
  platform.os = Object.defineProperty({ ...platform.os }, 'apple', {
    get: () => appleOverride.value ?? actual.platform.os.apple,
    enumerable: true,
    configurable: true,
  });
  return { ...actual, platform };
}
