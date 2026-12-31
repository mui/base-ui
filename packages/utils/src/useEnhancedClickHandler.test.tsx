import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import { useEnhancedClickHandler } from './useEnhancedClickHandler';
import type { InteractionType } from './useEnhancedClickHandler';

type Handler = (
  event: React.MouseEvent | React.PointerEvent,
  interactionType: InteractionType,
) => void;

function TestButton(props: { onInteraction: Handler; preventPointerDown?: boolean }) {
  const { onInteraction, preventPointerDown = false } = props;
  const { onClick, onPointerDown } = useEnhancedClickHandler(onInteraction);

  return (
    <button
      onClick={onClick}
      onPointerDown={(event) => {
        if (preventPointerDown) {
          event.preventDefault();
        }

        onPointerDown(event);
      }}
    />
  );
}

function getCalls(spy: ReturnType<typeof vi.fn<Handler>>) {
  return spy.mock.calls.map(([event, interactionType]) => [event.type, interactionType]);
}

describe('useEnhancedClickHandler', () => {
  const { render } = createRenderer();

  it('reports the pointer type of the press on pointerdown and on the click that follows', () => {
    const onInteraction = vi.fn<Handler>();
    render(<TestButton onInteraction={onInteraction} />);

    const button = screen.getByRole('button');

    fireEvent.pointerDown(button, { pointerType: 'touch' });
    fireEvent.click(button, { detail: 1 });

    expect(getCalls(onInteraction)).toEqual([
      ['pointerdown', 'touch'],
      ['click', 'touch'],
    ]);
  });

  it('uses the pointer type of a press for one click only', () => {
    const onInteraction = vi.fn<Handler>();
    render(<TestButton onInteraction={onInteraction} />);

    const button = screen.getByRole('button');

    fireEvent.pointerDown(button, { pointerType: 'touch' });
    fireEvent.click(button, { detail: 1 });
    fireEvent.click(button, { detail: 1 });

    expect(getCalls(onInteraction)).toEqual([
      ['pointerdown', 'touch'],
      ['click', 'touch'],
      ['click', ''],
    ]);
  });

  it('reports a click without a pointer as `keyboard` and keeps the pointer type of the press', () => {
    const onInteraction = vi.fn<Handler>();
    render(<TestButton onInteraction={onInteraction} />);

    const button = screen.getByRole('button');

    fireEvent.pointerDown(button, { pointerType: 'pen' });
    fireEvent.click(button, { detail: 0 });
    fireEvent.click(button, { detail: 1 });

    expect(getCalls(onInteraction)).toEqual([
      ['pointerdown', 'pen'],
      ['click', 'keyboard'],
      ['click', 'pen'],
    ]);
  });

  it('ignores a press whose pointerdown was prevented', () => {
    const onInteraction = vi.fn<Handler>();
    render(<TestButton onInteraction={onInteraction} preventPointerDown />);

    const button = screen.getByRole('button');

    fireEvent.pointerDown(button, { pointerType: 'touch' });
    fireEvent.click(button, { detail: 1 });

    expect(getCalls(onInteraction)).toEqual([['click', '']]);
  });

  it('prefers the pointer type of the click event over the one of the press', () => {
    const onInteraction = vi.fn<Handler>();
    let handlers!: ReturnType<typeof useEnhancedClickHandler>;

    function Test() {
      handlers = useEnhancedClickHandler(onInteraction);
      return null;
    }

    render(<Test />);

    handlers.onPointerDown({ type: 'pointerdown', pointerType: 'mouse' } as React.PointerEvent);
    handlers.onClick({ type: 'click', detail: 1, pointerType: 'touch' } as React.PointerEvent);

    expect(getCalls(onInteraction)).toEqual([
      ['pointerdown', 'mouse'],
      ['click', 'touch'],
    ]);
  });
});
