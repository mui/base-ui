import { expect, it, vi } from 'vitest';
import { fireEvent } from '@mui/internal-test-utils';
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
  it.skipIf(isJSDOM).each([
    { name: 'TalkBack', os: 'Android', press: pressWithScreenReader },
    { name: 'VoiceOver on iOS', os: 'iOS', press: pressWithIOSVoiceOver },
  ])('replaces the opt-in selection on a press from $name', async ({ os, press }) => {
    Object.assign(platform.os, { android: os === 'Android', ios: os === 'iOS' });
    const onSelectedValueChange = vi.fn();
    const view = await render({
      multiple: 'opt-in',
      items: [{ value: '1' }, { value: '2' }],
      defaultSelectedValue: ['1'],
      onSelectedValueChange,
    });
    expect(view.getSelectedTreeItems()).toEqual(['1']);

    press(view.getItemRoot('2'));
    expect(view.getSelectedTreeItems()).toEqual(['2']);
    press(view.getItemRoot('2'));
    expect(view.getSelectedTreeItems()).toEqual(['2']);
    expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
  });
});
