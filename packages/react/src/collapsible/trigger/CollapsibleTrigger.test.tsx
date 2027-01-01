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
        'CollapsibleRootContext is missing. Collapsible parts must be placed within <Collapsible.Root>.',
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

  it('reports the rendered trigger in onOpenChange details', async () => {
    const onOpenChange = vi.fn();
    const { user } = await render(
      <Collapsible.Root onOpenChange={onOpenChange}>
        <Collapsible.Trigger nativeButton={false} render={<span />}>
          <strong>Trigger</strong>
        </Collapsible.Trigger>
      </Collapsible.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Trigger' });
    await user.click(screen.getByText('Trigger'));

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
      true,
      expect.objectContaining({ reason: 'trigger-press', trigger }),
    );
  });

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
});
