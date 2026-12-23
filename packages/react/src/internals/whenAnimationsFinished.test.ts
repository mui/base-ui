import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushMicrotasks } from '@mui/internal-test-utils';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { whenAnimationsFinished } from './whenAnimationsFinished';

function createAnimation() {
  let finish!: () => void;
  let cancel!: () => void;
  const finished = new Promise<void>((resolve, reject) => {
    finish = resolve;
    cancel = reject;
  });
  const effect = { getTiming: () => ({ duration: 1, iterations: 1 }) };
  return { animation: { finished, effect } as unknown as Animation, finish, cancel };
}

async function nextFrame() {
  await new Promise<void>((resolve) => {
    AnimationFrame.request(() => resolve());
  });
  await flushMicrotasks();
}

describe('whenAnimationsFinished', () => {
  let element: HTMLElement;
  let animations: Animation[];

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
    animations = [];
    element = document.createElement('div');
    element.getAnimations = vi.fn(() => animations);
    document.body.append(element);
  });

  afterEach(() => {
    element.remove();
  });

  it('executes the function a frame later when there are no animations', async () => {
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished);

    await Promise.resolve();
    expect(onFinished).not.toHaveBeenCalled();

    await nextFrame();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('waits for an animation started later in the same frame', async () => {
    const { animation, finish } = createAnimation();
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished);
    AnimationFrame.request(() => {
      animations = [animation];
    });

    await nextFrame();
    expect(element.getAnimations).toHaveBeenCalledTimes(1);
    expect(onFinished).not.toHaveBeenCalled();

    finish();
    await flushMicrotasks();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('waits for the replacement of a canceled animation', async () => {
    const initial = createAnimation();
    const replacement = createAnimation();
    animations = [initial.animation];
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished);
    await nextFrame();

    animations = [replacement.animation];
    initial.cancel();
    await flushMicrotasks();
    expect(element.getAnimations).toHaveBeenCalledTimes(2);
    expect(onFinished).not.toHaveBeenCalled();

    replacement.finish();
    await flushMicrotasks();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('waits for the starting style to be removed when requested', async () => {
    element.setAttribute('data-starting-style', '');
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished, null, true);

    await nextFrame();
    expect(element.getAnimations).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();

    element.removeAttribute('data-starting-style');
    await flushMicrotasks();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('does not wait for the starting style to be removed by default', async () => {
    element.setAttribute('data-starting-style', '');
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished);

    await nextFrame();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('does not look up animations when aborted before the first frame', async () => {
    const aborted = new AbortController();
    const onAborted = vi.fn();
    const onFinished = vi.fn();
    const other = document.createElement('div');
    other.getAnimations = () => [];
    whenAnimationsFinished(element, onAborted, aborted.signal);
    whenAnimationsFinished(other, onFinished, new AbortController().signal);

    aborted.abort();
    await nextFrame();
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(element.getAnimations).not.toHaveBeenCalled();
    expect(onAborted).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'finishes', end: 'finish' as const },
    { name: 'is canceled', end: 'cancel' as const },
  ])('does not execute the function when aborted before the animation $name', async ({ end }) => {
    const current = createAnimation();
    animations = [current.animation];
    const controller = new AbortController();
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished, controller.signal);
    await nextFrame();
    expect(element.getAnimations).toHaveBeenCalledTimes(1);

    controller.abort();
    animations = [];
    current[end]();
    await flushMicrotasks();
    expect(element.getAnimations).toHaveBeenCalledTimes(1);
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('stops watching the starting style when aborted', async () => {
    element.setAttribute('data-starting-style', '');
    const controller = new AbortController();
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished, controller.signal, true);

    controller.abort();
    element.removeAttribute('data-starting-style');
    await flushMicrotasks();
    expect(element.getAnimations).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('executes the function immediately when animations are disabled', () => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
    const onFinished = vi.fn();
    whenAnimationsFinished(element, onFinished);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('does nothing without an element', async () => {
    const onFinished = vi.fn();
    whenAnimationsFinished(null, onFinished);
    await nextFrame();
    expect(onFinished).not.toHaveBeenCalled();
  });
});
