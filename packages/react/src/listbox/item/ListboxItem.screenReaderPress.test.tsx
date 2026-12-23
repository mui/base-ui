import { describe, expect, it, vi } from 'vitest';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { platform } from '@base-ui/utils/platform';
import { screen } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, pressWithScreenReader } from '#test-utils';

vi.mock('@base-ui/utils/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@base-ui/utils/platform')>();
  return { platform: { ...actual.platform, os: { ...actual.platform.os } } };
});

describe.skipIf(isJSDOM)('<Listbox.Item /> screen reader presses', () => {
  const { render } = createRenderer();

  it.each([{ os: 'Android' }, { os: 'iOS' }, { os: 'desktop' }])(
    'replaces the opt-in selection on a screen reader press on $os',
    async ({ os }) => {
      Object.assign(platform.os, { android: os === 'Android', ios: os === 'iOS' });
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple="opt-in" defaultValue={['a']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">Apple</Listbox.Item>
            <Listbox.Item value="b">Banana</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      const [apple, banana] = screen.getAllByRole('option');
      const selected = () => screen.getAllByRole('option', { selected: true });
      expect(selected()).toEqual([apple]);
      pressWithScreenReader(banana);
      expect(selected()).toEqual([banana]);
      pressWithScreenReader(banana);
      expect(selected()).toEqual([banana]);
      expect(handleValueChange.mock.calls.map(([value]) => value)).toEqual([['b']]);
    },
  );
});
