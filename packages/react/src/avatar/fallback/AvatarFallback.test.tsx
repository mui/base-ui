import type { Mock } from 'vitest';
import { vi, expect, describe, beforeEach, afterEach, it } from 'vitest';
import * as React from 'react';
import { Avatar } from '@base-ui/react/avatar';
import { waitFor, screen } from '@mui/internal-test-utils';
import { describeConformance, createRenderer, isJSDOM } from '#test-utils';
import { useImageLoadingStatus } from '../image/useImageLoadingStatus';
import type { ImageLoadingStatus } from '../root/AvatarRoot';

vi.mock('../image/useImageLoadingStatus');

function mockLoadingStatus(getStatus: (src: string | undefined) => ImageLoadingStatus) {
  (useImageLoadingStatus as Mock).mockImplementation((src: string | undefined) => [
    getStatus(src),
    () => {},
  ]);
}

describe('<Avatar.Fallback />', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    // The global `vi.resetAllMocks()` teardown clears the implementation, and the component
    // destructures the hook's return value, so every test needs a stub in place.
    mockLoadingStatus(() => 'idle');
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describeConformance(<Avatar.Fallback />, () => ({
    render: (node) => {
      return render(<Avatar.Root>{node}</Avatar.Root>);
    },
    refInstanceof: window.HTMLSpanElement,
  }));

  it.skipIf(!isJSDOM)('should not render the children if the image loaded', async () => {
    mockLoadingStatus(() => 'loaded');

    await render(
      <Avatar.Root>
        <Avatar.Image />
        <Avatar.Fallback data-testid="fallback" />
      </Avatar.Root>,
    );

    await waitFor(() => {
      expect(screen.queryByTestId('fallback')).toBe(null);
    });
  });

  it.skipIf(!isJSDOM)('should render the fallback if the image fails to load', async () => {
    mockLoadingStatus(() => 'error');

    await render(
      <Avatar.Root>
        <Avatar.Image />
        <Avatar.Fallback>AC</Avatar.Fallback>
      </Avatar.Root>,
    );

    await waitFor(() => {
      expect(screen.queryByText('AC')).not.toBe(null);
    });
  });

  it.skipIf(!isJSDOM)('shows the fallback when a loaded image is unmounted', async () => {
    mockLoadingStatus(() => 'loaded');

    function Test() {
      const [showImage, setShowImage] = React.useState(true);

      return (
        <div>
          <button onClick={() => setShowImage(false)}>Hide image</button>
          <Avatar.Root>
            {showImage && <Avatar.Image data-testid="image" src="avatar.png" />}
            <Avatar.Fallback data-testid="fallback">AC</Avatar.Fallback>
          </Avatar.Root>
        </div>
      );
    }

    const { user } = await render(<Test />);

    await waitFor(() => {
      expect(screen.queryByTestId('fallback')).toBe(null);
    });
    expect(screen.getByTestId('image')).not.toBe(null);

    await user.click(screen.getByText('Hide image'));

    await waitFor(() => {
      expect(screen.getByTestId('fallback')).not.toBe(null);
    });
    expect(screen.queryByTestId('image')).toBe(null);
  });

  describe.skipIf(!isJSDOM)('prop: delay', () => {
    const { clock, render: renderFakeTimers } = createRenderer();

    clock.withFakeTimers();

    it('shows the fallback when the delay has elapsed', async () => {
      await renderFakeTimers(
        <Avatar.Root>
          <Avatar.Image />
          <Avatar.Fallback delay={100}>AC</Avatar.Fallback>
        </Avatar.Root>,
      );

      expect(screen.queryByText('AC')).toBe(null);

      clock.tick(100);

      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('shows the fallback immediately when the image fails to load', async () => {
      mockLoadingStatus(() => 'error');

      await renderFakeTimers(
        <Avatar.Root>
          <Avatar.Image src="avatar.png" />
          <Avatar.Fallback delay={100}>AC</Avatar.Fallback>
        </Avatar.Root>,
      );

      // No timers are advanced: a failed image must not wait for the delay.
      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('shows the fallback immediately when a loading image fails', async () => {
      mockLoadingStatus((src) => (src === 'bad.png' ? 'error' : 'loading'));

      function Test(props: { src?: string }) {
        return (
          <Avatar.Root>
            <Avatar.Image src={props.src} />
            <Avatar.Fallback delay={100}>AC</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { setProps } = await renderFakeTimers(<Test src="avatar.png" />);

      expect(screen.queryByText('AC')).toBe(null);

      clock.tick(50);
      expect(screen.queryByText('AC')).toBe(null);

      // The request fails halfway through the delay: the fallback shows without
      // waiting for the remaining 50 ms.
      await setProps({ src: 'bad.png' });
      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('still waits for the delay while the image is loading', async () => {
      mockLoadingStatus(() => 'loading');

      await renderFakeTimers(
        <Avatar.Root>
          <Avatar.Image />
          <Avatar.Fallback delay={100}>AC</Avatar.Fallback>
        </Avatar.Root>,
      );

      expect(screen.queryByText('AC')).toBe(null);

      clock.tick(100);

      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('keeps the fallback hidden when the src arrives after mount until the delay elapses', async () => {
      mockLoadingStatus((src) => (src ? 'loading' : 'error'));

      function Test(props: { src?: string }) {
        return (
          <Avatar.Root>
            <Avatar.Image src={props.src} />
            <Avatar.Fallback delay={100}>AC</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { setProps } = await renderFakeTimers(<Test />);

      // No request has started yet, so the missing `src` must not skip the delay
      // and flash the fallback before the source arrives.
      expect(screen.queryByText('AC')).toBe(null);

      clock.tick(50);
      expect(screen.queryByText('AC')).toBe(null);

      await setProps({ src: 'avatar.png' });
      expect(screen.queryByText('AC')).toBe(null);

      // The delay is measured from mount, not restarted by the source change.
      clock.tick(49);
      expect(screen.queryByText('AC')).toBe(null);

      clock.tick(1);
      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('shows the fallback immediately when delay is 0', async () => {
      mockLoadingStatus(() => 'error');

      await renderFakeTimers(
        <Avatar.Root>
          <Avatar.Image />
          <Avatar.Fallback delay={0}>AC</Avatar.Fallback>
        </Avatar.Root>,
      );

      // No timers are advanced: `delay={0}` must render synchronously on mount.
      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('shows the fallback when delay changes to 0', async () => {
      mockLoadingStatus(() => 'loading');

      function Test(props: { delay?: number }) {
        return (
          <Avatar.Root>
            <Avatar.Image />
            <Avatar.Fallback delay={props.delay}>AC</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { setProps } = await renderFakeTimers(<Test delay={100} />);

      expect(screen.queryByText('AC')).toBe(null);

      await setProps({ delay: 0 });

      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('keeps the fallback visible when delay changes from undefined to a number', async () => {
      mockLoadingStatus(() => 'error');

      function Test(props: { delay?: number }) {
        return (
          <Avatar.Root>
            <Avatar.Image />
            <Avatar.Fallback delay={props.delay}>AC</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { setProps } = await renderFakeTimers(<Test />);

      expect(screen.queryByText('AC')).not.toBe(null);

      await setProps({ delay: 100 });

      expect(screen.queryByText('AC')).not.toBe(null);
    });

    it('keeps the fallback visible across a number -> undefined -> number delay change', async () => {
      mockLoadingStatus(() => 'loading');

      function Test(props: { delay?: number }) {
        return (
          <Avatar.Root>
            <Avatar.Image />
            <Avatar.Fallback delay={props.delay}>AC</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { setProps } = await renderFakeTimers(<Test delay={100} />);

      // Fallback is hidden until the delay elapses.
      expect(screen.queryByText('AC')).toBe(null);

      // Removing the delay before it elapses shows the fallback immediately.
      await setProps({ delay: undefined });
      expect(screen.queryByText('AC')).not.toBe(null);

      // Restoring the delay must not re-hide the already-visible fallback.
      await setProps({ delay: 100 });
      expect(screen.queryByText('AC')).not.toBe(null);
    });
  });

  it.skipIf(!isJSDOM)(
    'keeps fallback mounted and image unmounted while the image is loading',
    async () => {
      mockLoadingStatus((src) => (src ? 'loading' : 'error'));

      function Test() {
        const [showImage, setShowImage] = React.useState(false);

        function handleShowImage() {
          setShowImage(true);
        }

        return (
          <div>
            <button onClick={handleShowImage}>Show image</button>
            <Avatar.Root>
              <Avatar.Image data-testid="image" src={showImage ? 'avatar.png' : undefined} />
              <Avatar.Fallback data-testid="fallback">AC</Avatar.Fallback>
            </Avatar.Root>
          </div>
        );
      }

      const { user } = await render(<Test />);

      expect(screen.queryByTestId('image')).toBe(null);
      expect(screen.getByTestId('fallback')).not.toBe(null);

      await user.click(screen.getByText('Show image'));

      expect(screen.queryByTestId('image')).toBe(null);
      expect(screen.getByTestId('fallback')).not.toBe(null);
    },
  );

  describe.skipIf(isJSDOM)('regression', () => {
    afterEach(() => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
    });

    it('keeps only one of image or fallback mounted when switching to image', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      mockLoadingStatus((src) => (src ? 'loaded' : 'error'));

      const style = `
        @keyframes test-exit {
          to {
            opacity: 0;
          }
        }

        .animation-test-fallback[data-ending-style] {
          animation: test-exit 2s;
        }
      `;

      function Test() {
        const [showImage, setShowImage] = React.useState(false);

        function handleShowImage() {
          setShowImage(true);
        }

        return (
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <button onClick={handleShowImage}>Show image</button>
            <Avatar.Root>
              <Avatar.Image data-testid="image" src={showImage ? 'avatar.png' : undefined} />
              <Avatar.Fallback className="animation-test-fallback" data-testid="fallback">
                AC
              </Avatar.Fallback>
            </Avatar.Root>
          </div>
        );
      }

      const { user } = await render(<Test />);

      expect(screen.queryByTestId('image')).toBe(null);
      expect(screen.getByTestId('fallback')).not.toBe(null);

      await user.click(screen.getByText('Show image'));

      // The fallback unmounts once the image reports `loaded` to the root, after the image mounts.
      await waitFor(() => {
        expect(screen.queryByTestId('fallback')).toBe(null);
      });
      expect(screen.queryByTestId('image')).not.toBe(null);
    });
  });
});
