import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent } from '@mui/internal-test-utils';
import { platform } from '@base-ui/utils/platform';
import { isJSDOM, pressWithScreenReader } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';

vi.mock('@base-ui/utils/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@base-ui/utils/platform')>();
  return { platform: { ...actual.platform, os: { ...actual.platform.os } } };
});

/**
 * Presses an element the way VoiceOver on iOS does: a touch press with no pressure and a size
 * under a pixel, followed by a `detail: 0` click.
 */
function pressWithIOSVoiceOver(element: Element) {
  const pointerInit = { pointerType: 'touch', width: 0.333, height: 0.333, pressure: 0 };
  fireEvent.pointerDown(element, { ...pointerInit, detail: 0 });
  fireEvent.pointerUp(element, pointerInit);
  fireEvent.click(element, { detail: 0 });
}

describeTree('TreeRoot - Screen reader presses', ({ render }) => {
  // `isVirtualPointerEvent` returns `false` under jsdom, so the press is only recognized in a
  // browser.
  describe.skipIf(isJSDOM)('opt-in multiple selection', () => {
    async function renderOptIn(os: 'Android' | 'iOS' | 'desktop') {
      Object.assign(platform.os, { android: os === 'Android', ios: os === 'iOS' });
      return render({
        multiple: 'opt-in',
        items: [{ value: '1' }, { value: '2' }],
        defaultSelectedValue: ['1'],
      });
    }

    it.each([
      {
        name: 'TalkBack',
        behavior: 'adds, then removes, the item',
        os: 'Android' as const,
        press: pressWithScreenReader,
        first: ['1', '2'],
        second: ['1'],
      },
      {
        name: 'VoiceOver on iOS',
        behavior: 'adds, then removes, the item',
        os: 'iOS' as const,
        press: pressWithIOSVoiceOver,
        first: ['1', '2'],
        second: ['1'],
      },
      {
        name: 'a desktop screen reader',
        behavior: 'replaces the selection with the item',
        os: 'desktop' as const,
        press: pressWithScreenReader,
        first: ['2'],
        second: ['2'],
      },
    ])('$behavior on two presses from $name', async ({ os, press, first, second }) => {
      const view = await renderOptIn(os);
      expect(view.getSelectedTreeItems()).toEqual(['1']);

      press(view.getItemRoot('2'));
      expect(view.getSelectedTreeItems()).toEqual(first);

      press(view.getItemRoot('2'));
      expect(view.getSelectedTreeItems()).toEqual(second);
    });

    it.each([
      { name: 'a canceled pointer and a click', cancel: true },
      { name: 'Space', cancel: false },
    ])('replaces the selection when a TalkBack press is followed by $name', async ({ cancel }) => {
      const view = await renderOptIn('Android');
      const item = view.getItemRoot('2');
      act(() => {
        item.focus();
      });

      fireEvent.pointerDown(item, { pointerType: 'mouse', width: 1, height: 1, pressure: 0 });
      if (cancel) {
        fireEvent.pointerCancel(item);
        fireEvent.click(item, { detail: 0 });
      } else {
        await view.user.keyboard(' ');
      }
      expect(view.getSelectedTreeItems()).toEqual(['2']);
    });
  });
});
