import { describe, expect, it, vi } from 'vitest';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { platform } from '@base-ui/utils/platform';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, pressWithScreenReader } from '#test-utils';

vi.mock('@base-ui/utils/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@base-ui/utils/platform')>();
  return { platform: { ...actual.platform, os: { ...actual.platform.os } } };
});

describe.skipIf(isJSDOM)('<Listbox.Item /> screen reader presses', () => {
  const { render } = createRenderer();

  async function renderOptIn(os: 'Android' | 'iOS' | 'desktop') {
    Object.assign(platform.os, { android: os === 'Android', ios: os === 'iOS' });
    const handleValueChange = vi.fn();
    const { user } = await render(
      <Listbox.Root multiple="opt-in" defaultValue={['a']} onValueChange={handleValueChange}>
        <Listbox.List>
          <Listbox.Item value="a">Apple</Listbox.Item>
          <Listbox.Item value="b">Banana</Listbox.Item>
        </Listbox.List>
      </Listbox.Root>,
    );
    const banana = screen.getByRole('option', { name: 'Banana' });
    return { banana, handleValueChange, user };
  }

  it.each([
    { os: 'Android' as const, first: ['Apple', 'Banana'], second: ['Apple'] },
    { os: 'iOS' as const, first: ['Apple', 'Banana'], second: ['Apple'] },
    { os: 'desktop' as const, first: ['Banana'], second: ['Banana'] },
  ])('applies opt-in selection for a screen reader press on $os', async ({ os, first, second }) => {
    const { banana } = await renderOptIn(os);
    const selected = () =>
      screen.getAllByRole('option', { selected: true }).map((item) => item.textContent);
    expect(selected()).toEqual(['Apple']);
    pressWithScreenReader(banana);
    expect(selected()).toEqual(first);
    pressWithScreenReader(banana);
    expect(selected()).toEqual(second);
  });

  it.each([
    { name: 'a click after pointer cancellation', cancel: true },
    { name: 'a keyboard press', cancel: false },
  ])('replaces the selection on $name after a virtual pointerdown', async ({ cancel }) => {
    const { banana, handleValueChange, user } = await renderOptIn('Android');
    await act(async () => banana.focus());
    fireEvent.pointerDown(banana, { pointerType: 'mouse', width: 1, height: 1, pressure: 0 });
    if (cancel) {
      fireEvent.pointerCancel(banana);
      fireEvent.click(banana);
    } else {
      await user.keyboard('{Enter}');
    }
    expect(handleValueChange.mock.calls.map(([value]) => value)).toEqual([['b']]);
  });
});
