import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { Collapsible } from '@base-ui/react/collapsible';
import { createRenderer, describeConformance } from '#test-utils';

describe('<Collapsible.Trigger />', () => {
  const { render } = createRenderer();

  it('throws when rendered outside a Collapsible.Root', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Collapsible.Trigger />)).rejects.toThrow(
        'Base UI: CollapsibleRootContext is missing. Collapsible parts must be placed within <Collapsible.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  describeConformance(<Collapsible.Trigger />, () => ({
    refInstanceof: window.HTMLButtonElement,
    testRenderPropWith: 'button',
    button: true,
    render: (node) => render(<Collapsible.Root>{node}</Collapsible.Root>),
  }));

  it('renders the disabled attribute when disabled', async () => {
    await render(
      <Collapsible.Root disabled>
        <Collapsible.Trigger>Trigger</Collapsible.Trigger>
      </Collapsible.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Trigger' });
    expect(trigger).toBeDisabled();
    expect(trigger).not.toHaveAttribute('aria-disabled');
  });

  it('stays disabled when the root is disabled and `disabled={false}` is passed', async () => {
    const onOpenChange = vi.fn();
    const { user } = await render(
      <Collapsible.Root disabled onOpenChange={onOpenChange}>
        <Collapsible.Trigger disabled={false}>Trigger</Collapsible.Trigger>
      </Collapsible.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Trigger' });
    expect(trigger).toBeDisabled();

    await user.click(trigger);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('adds data-disabled when only the trigger is disabled', async () => {
    await render(
      <Collapsible.Root>
        <Collapsible.Trigger disabled>Trigger</Collapsible.Trigger>
      </Collapsible.Root>,
    );

    expect(screen.getByRole('button', { name: 'Trigger' })).toHaveAttribute('data-disabled');
  });

  it('removes a disabled non-native trigger from the tab order', async () => {
    const { user } = await render(
      <Collapsible.Root disabled>
        <Collapsible.Trigger nativeButton={false} render={<span />}>
          Trigger
        </Collapsible.Trigger>
      </Collapsible.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Trigger' });
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    expect(trigger).toHaveAttribute('tabindex', '-1');
    expect(trigger).not.toHaveAttribute('disabled');

    await user.keyboard('[Tab]');
    expect(trigger).not.toHaveFocus();
  });

  it('forwards the id prop', async () => {
    await render(
      <Collapsible.Root>
        <Collapsible.Trigger id="custom-trigger-id">Trigger</Collapsible.Trigger>
      </Collapsible.Root>,
    );

    expect(screen.getByRole('button', { name: 'Trigger' })).toHaveAttribute(
      'id',
      'custom-trigger-id',
    );
  });

  it('passes state to className and style callbacks', async () => {
    const closedClassNameSpy = vi.fn(
      (state: Collapsible.Trigger.State) => `trigger-${state.open ? 'open' : 'closed'}`,
    );
    const closedStyleSpy = vi.fn((state: Collapsible.Trigger.State) => ({
      opacity: state.disabled ? 0.5 : 1,
    }));
    const openDisabledClassNameSpy = vi.fn(
      (state: Collapsible.Trigger.State) => `trigger-${state.open ? 'open' : 'closed'}`,
    );
    const openDisabledStyleSpy = vi.fn((state: Collapsible.Trigger.State) => ({
      opacity: state.disabled ? 0.5 : 1,
    }));

    await render(
      <React.Fragment>
        <Collapsible.Root>
          <Collapsible.Trigger className={closedClassNameSpy} style={closedStyleSpy}>
            Closed trigger
          </Collapsible.Trigger>
        </Collapsible.Root>
        <Collapsible.Root defaultOpen>
          <Collapsible.Trigger
            disabled
            className={openDisabledClassNameSpy}
            style={openDisabledStyleSpy}
          >
            Disabled trigger
          </Collapsible.Trigger>
        </Collapsible.Root>
      </React.Fragment>,
    );

    const closedTrigger = screen.getByRole('button', { name: 'Closed trigger' });
    const disabledTrigger = screen.getByRole('button', { name: 'Disabled trigger' });

    expect(closedTrigger).toHaveClass('trigger-closed');
    expect(closedTrigger).toHaveStyle({ opacity: '1' });
    expect(disabledTrigger).toHaveClass('trigger-open');
    expect(disabledTrigger).toHaveStyle({ opacity: '0.5' });

    const expectedClosedState: Collapsible.Trigger.State = {
      open: false,
      disabled: false,
      transitionStatus: undefined,
    };
    const expectedOpenDisabledState: Collapsible.Trigger.State = {
      open: true,
      disabled: true,
      transitionStatus: 'idle',
    };

    expect(closedClassNameSpy).toHaveBeenLastCalledWith(expectedClosedState);
    expect(closedStyleSpy).toHaveBeenLastCalledWith(expectedClosedState);
    expect(openDisabledClassNameSpy).toHaveBeenLastCalledWith(expectedOpenDisabledState);
    expect(openDisabledStyleSpy).toHaveBeenLastCalledWith(expectedOpenDisabledState);
  });
});
