import { expect, vi, describe, it } from 'vitest';
import { screen, waitFor } from '@mui/internal-test-utils';
import { Accordion } from '@base-ui/react/accordion';
import { describeConformance, createRenderer, isJSDOM } from '#test-utils';

describe('<Accordion.Item />', () => {
  const { render } = createRenderer();

  it('throws when rendered outside an Accordion.Root', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Accordion.Item />)).rejects.toThrow(
        'AccordionRootContext is missing. Accordion parts must be placed within <Accordion.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  describeConformance(<Accordion.Item />, () => ({
    render: (node) => {
      return render(<Accordion.Root>{node}</Accordion.Root>);
    },
    refInstanceof: window.HTMLDivElement,
  }));

  describe('state', () => {
    it.skipIf(isJSDOM)(
      'does not report hidden=true after the item has started opening',
      async () => {
        const renderSpy = vi.fn();
        const { user } = await render(
          <Accordion.Root>
            <Accordion.Item
              render={(props, state) => {
                renderSpy(state);
                return <div {...props} />;
              }}
            >
              <Accordion.Header>
                <Accordion.Trigger>Trigger</Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Panel>Panel</Accordion.Panel>
            </Accordion.Item>
          </Accordion.Root>,
        );

        const trigger = screen.getByRole('button', { name: 'Trigger' });
        expect(renderSpy.mock.lastCall?.[0]).toMatchObject({ open: false, hidden: true });

        await user.click(trigger);
        expect(renderSpy.mock.lastCall?.[0]).toMatchObject({ open: true, hidden: false });

        await user.click(trigger);
        await waitFor(() =>
          expect(renderSpy.mock.lastCall?.[0]).toMatchObject({ open: false, hidden: true }),
        );

        expect(
          renderSpy.mock.calls.some(([state]) => state.open === true && state.hidden === true),
        ).toBe(false);
      },
    );
  });
});
