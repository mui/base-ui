import { expect, vi, describe, it } from 'vitest';
import { mergeProps, mergePropsN } from '@base-ui/react/merge-props';
import type { BaseUIEvent } from '../internals/types';

describe('mergeProps', () => {
  it('merges event handlers', () => {
    const theirProps = {
      onClick: vi.fn(),
      onKeyDown: vi.fn(),
    };
    const ourProps = {
      onClick: vi.fn(),
      onPaste: vi.fn(),
    };
    const mergedProps = mergeProps<'button'>(ourProps, theirProps);

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);
    mergedProps.onKeyDown?.({ nativeEvent: new KeyboardEvent('keydown') } as any);
    mergedProps.onPaste?.({ nativeEvent: new Event('paste') } as any);

    expect(theirProps.onClick.mock.invocationCallOrder[0]).toBeLessThan(
      ourProps.onClick.mock.invocationCallOrder[0],
    );
    expect(theirProps.onClick.mock.calls.length).toBe(1);
    expect(ourProps.onClick.mock.calls.length).toBe(1);
    expect(theirProps.onKeyDown.mock.calls.length).toBe(1);
    expect(ourProps.onPaste.mock.calls.length).toBe(1);
  });

  it('merges multiple event handlers', () => {
    const log: string[] = [];

    const mergedProps = mergeProps<'button'>(
      {
        onClick() {
          log.push('3');
        },
      },
      {
        onClick() {
          log.push('2');
        },
      },
      {
        onClick() {
          log.push('1');
        },
      },
    );

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);
    expect(log).toEqual(['1', '2', '3']);
  });

  it('merges undefined event handlers', () => {
    const log: string[] = [];

    const mergedProps = mergeProps<'button'>(
      {
        onClick() {
          log.push('3');
        },
      },
      {
        onClick: undefined,
      },
      {
        onClick() {
          log.push('1');
        },
      },
    );

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);
    expect(log).toEqual(['1', '3']);
  });

  it('makes a lone synthetic event handler preventable', () => {
    let prevented = false;

    const mergedProps = mergeProps<'button'>(
      {},
      {
        onMouseDown(event) {
          event.preventBaseUIHandler();
          prevented = event.baseUIHandlerPrevented === true;
        },
      },
    );

    mergedProps.onMouseDown?.({ nativeEvent: new MouseEvent('mousedown') } as any);

    expect(prevented).toBe(true);
  });

  it('makes a first-position synthetic event handler preventable', () => {
    let prevented = false;

    const mergedProps = mergeProps<'button'>(
      {
        onMouseDown(event) {
          event.preventBaseUIHandler();
          prevented = event.baseUIHandlerPrevented === true;
        },
      },
      {
        id: 'test-button',
      },
    );

    mergedProps.onMouseDown?.({ nativeEvent: new MouseEvent('mousedown') } as any);

    expect(prevented).toBe(true);
  });

  it('makes a first-position synthetic event handler preventable in mergePropsN', () => {
    let prevented = false;

    const mergedProps = mergePropsN<'button'>([
      {
        onMouseDown(event) {
          event.preventBaseUIHandler();
          prevented = event.baseUIHandlerPrevented === true;
        },
      },
      {
        id: 'test-button',
      },
    ]);

    mergedProps.onMouseDown?.({ nativeEvent: new MouseEvent('mousedown') } as any);

    expect(prevented).toBe(true);
  });

  it('makes a lone obscure synthetic event handler preventable', () => {
    let prevented = false;

    const mergedProps = mergeProps<'button'>(
      {},
      {
        onContextMenu(event) {
          event.preventBaseUIHandler();
          prevented = event.baseUIHandlerPrevented === true;
        },
      },
    );

    mergedProps.onContextMenu?.({ nativeEvent: new MouseEvent('contextmenu') } as any);

    expect(prevented).toBe(true);
  });

  it('leaves functions with non-event prop names unwrapped', () => {
    const props = { isActive: vi.fn(), OnClick: vi.fn(), on: vi.fn(), onchange: vi.fn() };
    const merged = mergeProps<React.ComponentType<typeof props>>(props, undefined);

    expect(merged.isActive).toBe(props.isActive);
    expect(merged.OnClick).toBe(props.OnClick);
    expect(merged.on).toBe(props.on);
    expect(merged.onchange).toBe(props.onchange);
  });

  it('merges styles', () => {
    const theirProps = {
      style: { color: 'red' },
    };
    const ourProps = {
      style: { color: 'blue', backgroundColor: 'blue' },
    };
    const mergedProps = mergeProps<'div'>(ourProps, theirProps);

    expect(mergedProps.style).toEqual({
      color: 'red',
      backgroundColor: 'blue',
    });
  });

  it('merges styles with undefined', () => {
    const theirProps = {
      style: { color: 'red' },
    };
    const ourProps = {};

    const mergedProps = mergeProps<'button'>(ourProps, theirProps);

    expect(mergedProps.style).toEqual({
      color: 'red',
    });
  });

  it('does not merge styles if both are undefined', () => {
    const theirProps = {};
    const ourProps = {};
    const mergedProps = mergeProps<'button'>(ourProps, theirProps);

    expect(mergedProps.style).toBe(undefined);
  });

  it('merges classNames with rightmost first', () => {
    const theirProps = {
      className: 'external-class',
    };
    const ourProps = {
      className: 'internal-class',
    };
    const mergedProps = mergeProps<'div'>(ourProps, theirProps);

    expect(mergedProps.className).toBe('external-class internal-class');
  });

  it('merges multiple classNames', () => {
    const mergedProps = mergeProps<'div'>(
      {
        className: 'class-1',
      },
      {
        className: 'class-2',
      },
      {
        className: 'class-3',
      },
    );

    expect(mergedProps.className).toBe('class-3 class-2 class-1');
  });

  it('merges classNames with undefined', () => {
    const theirProps = {
      className: 'external-class',
    };
    const ourProps = {};

    const mergedProps = mergeProps<'button'>(ourProps, theirProps);

    expect(mergedProps.className).toBe('external-class');
  });

  it('does not merge classNames if both are undefined', () => {
    const theirProps = {};
    const ourProps = {};
    const mergedProps = mergeProps<'button'>(ourProps, theirProps);

    expect(mergedProps.className).toBe(undefined);
  });

  it('does not prevent internal handler if event.preventBaseUIHandler() is not called', () => {
    let ran = false;

    const mergedProps = mergeProps<'button'>(
      {
        onClick() {},
      },
      {
        onClick() {
          ran = true;
        },
      },
    );

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);

    expect(ran).toBe(true);
  });

  it('prevents internal handler if event.preventBaseUIHandler() is called', () => {
    let ran = false;

    const mergedProps = mergeProps<'button'>(
      {
        onClick: function onClick3() {
          ran = true;
        },
      },
      {
        onClick: function onClick2() {
          ran = true;
        },
      },
      {
        onClick: function onClick1(event) {
          event.preventBaseUIHandler();
        },
      },
    );

    const event = { nativeEvent: new MouseEvent('click') } as any;
    mergedProps.onClick?.(event);

    expect(ran).toBe(false);
  });

  it('prevents handlers merged after event.preventBaseUIHandler() is called', () => {
    const log: string[] = [];

    const mergedProps = mergeProps<any>(
      {
        onClick() {
          log.push('2');
        },
      },
      {
        onClick(event: BaseUIEvent<React.MouseEvent>) {
          event.preventBaseUIHandler();
          log.push('1');
        },
      },
      {
        onClick() {
          log.push('0');
        },
      },
    );

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') });

    expect(log).toEqual(['0', '1']);
  });

  it.each([
    { name: 'a boolean', eventArgument: true },
    { name: 'a number', eventArgument: 13 },
    { name: 'a string', eventArgument: 'newValue' },
    { name: 'an object', eventArgument: { key: 'value' } },
    { name: 'an object with a prevention flag', eventArgument: { baseUIHandlerPrevented: true } },
    { name: 'an array', eventArgument: ['value'] },
    { name: 'a function', eventArgument: () => 'value' },
  ])('handles non-standard event handlers called with $name', ({ eventArgument }) => {
    const log: string[] = [];

    const mergedProps = mergeProps<any>(
      {
        onValueChange() {
          log.push('1');
        },
      },
      {
        onValueChange() {
          log.push('0');
        },
      },
    );

    mergedProps.onValueChange(eventArgument);

    expect(log).toEqual(['0', '1']);
  });

  it('forwards all arguments for a lone non-standard event handler', () => {
    const handler = vi.fn();

    const mergedProps = mergeProps<any>(
      {},
      {
        onOpenChange: handler,
      },
    );

    const eventDetails = { reason: 'test' };
    mergedProps.onOpenChange?.(true, eventDetails);

    expect(handler).toHaveBeenCalledWith(true, eventDetails);
  });

  it('forwards all arguments and returns the rightmost non-standard handler result', () => {
    const log: Array<[string, boolean, { reason: string }]> = [];
    const eventDetails = { reason: 'test' };

    const mergedProps = mergeProps<any>(
      {
        onOpenChange(open: boolean, details: { reason: string }) {
          log.push(['ours', open, details]);
          return 'ours';
        },
      },
      {
        onOpenChange(open: boolean, details: { reason: string }) {
          log.push(['theirs', open, details]);
          return 'theirs';
        },
      },
    );

    expect(mergedProps.onOpenChange?.(true, eventDetails)).toBe('theirs');

    expect(log).toEqual([
      ['theirs', true, eventDetails],
      ['ours', true, eventDetails],
    ]);
  });

  it('forwards additional arguments for synthetic event handlers', () => {
    const log: Array<[string, string]> = [];

    const mergedProps = mergeProps<any>(
      {
        onMouseDown(_event: BaseUIEvent<React.MouseEvent>, details: { reason: string }) {
          log.push(['ours', details.reason]);
        },
      },
      {
        onMouseDown(_event: BaseUIEvent<React.MouseEvent>, details: { reason: string }) {
          log.push(['theirs', details.reason]);
        },
      },
    );

    mergedProps.onMouseDown?.({ nativeEvent: new MouseEvent('mousedown') } as any, {
      reason: 'pointer',
    });

    expect(log).toEqual([
      ['theirs', 'pointer'],
      ['ours', 'pointer'],
    ]);
  });

  it('merges internal props so that the ones defined first override the ones defined later', () => {
    const mergedProps = mergeProps<'button'>(
      {
        title: 'internal title 2',
      },
      {
        title: 'internal title 1',
      },
      {},
    );

    expect(mergedProps.title).toBe('internal title 1');
  });

  it('does not mutate the props it merges', () => {
    const handler = () => {};
    const first = { className: 'a', style: { color: 'red' }, onClick: handler };
    const second = { className: 'b', style: { color: 'blue' }, onClick: handler, id: 'second' };

    const mergedProps = mergeProps<'button'>(first, second);

    expect(mergedProps.className).toBe('b a');
    expect(first).toEqual({ className: 'a', style: { color: 'red' }, onClick: handler });
    expect(second).toEqual({
      className: 'b',
      style: { color: 'blue' },
      onClick: handler,
      id: 'second',
    });
  });

  it.each([
    { name: 'first', merge: (props: any) => mergeProps<'button'>(props, { id: 'other' }) },
    { name: 'last', merge: (props: any) => mergeProps<'button'>({ id: 'other' }, props) },
    { name: 'only', merge: (props: any) => mergeProps<'button'>(undefined, props) },
  ])('reads a getter once on the $name props', ({ merge }) => {
    const onClick = vi.fn();
    const read = vi.fn(() => (read.mock.calls.length === 1 ? onClick : undefined));
    const mergedProps = merge({
      get onClick() {
        return read();
      },
    });

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);

    expect(read).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: 'mergeProps', merge: () => mergeProps(undefined, undefined) },
    { name: 'mergePropsN', merge: () => mergePropsN([]) },
  ])('returns a new object from $name when there is nothing to merge', ({ merge }) => {
    expect(merge()).toEqual({});
    expect(merge()).not.toBe(merge());
  });

  it('skips undefined props between the ones it merges', () => {
    const calls: string[] = [];
    const mergedProps = mergeProps<'button'>(
      undefined,
      { className: 'a', onClick: () => calls.push('first') },
      undefined,
      { className: 'b', onClick: () => calls.push('second') },
      undefined,
    );

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);

    expect(mergedProps.className).toBe('b a');
    expect(calls).toEqual(['second', 'first']);
  });

  it('sets baseUIHandlerPrevented to true after calling preventBaseUIHandler()', () => {
    let observedFlag: boolean | undefined;

    const mergedProps = mergeProps<'button'>(
      {
        onClick() {},
      },
      {
        onClick(event) {
          event.preventBaseUIHandler();
          observedFlag = event.baseUIHandlerPrevented;
        },
      },
    );

    mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);

    expect(observedFlag).toBe(true);
  });

  describe('props getters', () => {
    it('calls the props getter with the props defined after it', () => {
      let observedProps;
      const propsGetter = vi.fn((props) => {
        observedProps = { ...props };
        return props;
      });

      mergeProps(
        {
          id: '2',
          className: 'test-class',
        },
        propsGetter,
        {
          id: '1',
          role: 'button',
        },
      );

      expect(propsGetter.mock.calls.length === 1).toBe(true);
      expect(observedProps).toEqual({ id: '2', className: 'test-class' });
    });

    it('calls the props getter with merged props defined after it', () => {
      let observedProps;
      const propsGetter = vi.fn((props) => {
        observedProps = { ...props };
        return props;
      });

      mergeProps(
        {
          role: 'button',
          className: 'test-class',
        },
        {
          role: 'tab',
        },
        propsGetter,
        {
          id: 'one',
        },
      );

      expect(propsGetter.mock.calls.length === 1).toBe(true);
      expect(observedProps).toEqual({
        role: 'tab',
        className: 'test-class',
      });
    });

    it('calls the props getter with an empty object if no props are defined after it', () => {
      let observedProps;
      const propsGetter = vi.fn((props) => {
        observedProps = { ...props };
        return props;
      });

      mergeProps(propsGetter, { id: '1' });

      expect(propsGetter.mock.calls.length === 1).toBe(true);
      expect(observedProps).toEqual({});
    });

    it('does not mutate a reused object returned by the first props getter', () => {
      const shared = { className: 'base' };

      const result = mergeProps(() => shared, {
        className: 'next',
      });

      expect(result).toEqual({
        className: 'next base',
      });
      expect(shared).toEqual({
        className: 'base',
      });
    });

    it('merges into the result of a props getter that is not first', () => {
      const result = mergeProps<'button'>(
        { id: 'first', title: 'first' },
        (props) => ({ id: props.id, className: 'getter' }),
        { className: 'last' },
      );

      expect(result).toEqual({ id: 'first', className: 'last getter' });
    });

    it('accepts the result of the props getter', () => {
      const propsGetter = () => ({ className: 'test-class' });
      const result = mergeProps(
        {
          id: 'two',
          role: 'tab',
        },
        {
          id: 'one',
        },
        propsGetter,
      );

      expect(result).toEqual({
        className: 'test-class',
      });
    });

    it('does not automatically prevent handlers that are manually called by getter handlers', () => {
      const log: string[] = [];

      const mergedProps = mergeProps<'button'>(
        {
          onClick() {
            log.push('first-handler');
          },
        },
        (props) => ({
          onClick(event: BaseUIEvent<React.MouseEvent>) {
            // Call preventBaseUIHandler to signal prevention
            event.preventBaseUIHandler();
            log.push('getter-handler');
            // Manually calling the previous handler - this bypasses automatic prevention!
            props.onClick?.({ nativeEvent: new MouseEvent('click') } as any);
          },
        }),
        {
          onClick() {
            // This handler does NOT call preventBaseUIHandler, so getter-handler runs
            log.push('last-handler');
          },
        },
      );

      mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);

      // last-handler runs first, then getter-handler (not prevented), then getter-handler
      // manually calls first-handler which runs despite preventBaseUIHandler being called
      expect(log).toEqual(['last-handler', 'getter-handler', 'first-handler']);
    });

    it('allows props getter handlers to check baseUIHandlerPrevented manually', () => {
      const log: string[] = [];

      const mergedProps = mergeProps<'button'>(
        {
          onClick() {
            log.push('first-handler');
          },
        },
        (props) => ({
          onClick(event: BaseUIEvent<React.MouseEvent>) {
            // Call preventBaseUIHandler to signal prevention
            event.preventBaseUIHandler();
            log.push('getter-handler');
            // Check the flag before manually calling previous handlers - this respects prevention
            if (!event.baseUIHandlerPrevented) {
              props.onClick?.({ nativeEvent: new MouseEvent('click') } as any);
            }
          },
        }),
        {
          onClick() {
            // This handler does NOT call preventBaseUIHandler, so getter-handler runs
            log.push('last-handler');
          },
        },
      );

      mergedProps.onClick?.({ nativeEvent: new MouseEvent('click') } as any);

      // first-handler does NOT run because getter-handler checks the flag before calling it
      expect(log).toEqual(['last-handler', 'getter-handler']);
    });
  });
});
