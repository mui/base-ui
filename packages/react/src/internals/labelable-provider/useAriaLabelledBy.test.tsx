import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Checkbox } from '@base-ui/react/checkbox';
import { Field } from '@base-ui/react/field';
import { createRenderer, isJSDOM } from '#test-utils';

describe('useAriaLabelledBy', () => {
  const { render } = createRenderer();

  it('uses a wrapping label that is not the direct parent', async () => {
    await render(
      <label>
        <span>
          <Checkbox.Root />
        </span>
        Label
      </label>,
    );

    expect(screen.getByRole('checkbox')).toHaveAttribute(
      'aria-labelledby',
      screen.getByText('Label').id,
    );
  });

  it('uses the first associated label in tree order', async () => {
    // The first labelled control reads `labels` when it re-renders, so the target must come after it
    // to be resolved from the index.
    await render(
      <div>
        <label htmlFor="other">Other</label>
        <Checkbox.Root id="other" />
        <label htmlFor="control">First</label>
        <label>
          <Checkbox.Root id="control" data-testid="target" />
          Second
        </label>
        <label htmlFor="control">Third</label>
      </div>,
    );

    expect(screen.getByTestId('target')).toHaveAttribute(
      'aria-labelledby',
      screen.getByText('First').id,
    );
  });

  it('ignores a wrapping label that labels another control', async () => {
    await render(
      <div>
        <input id="other" />
        <label htmlFor="other">
          <Checkbox.Root />
          Label
        </label>
      </div>,
    );

    expect(screen.getByRole('checkbox')).not.toHaveAttribute('aria-labelledby');
  });

  it('resolves each control when many mount together', async () => {
    const ids = ['a', 'b', 'c'];

    await render(
      <div>
        {ids.map((id) => (
          <React.Fragment key={id}>
            <label htmlFor={id}>Label {id}</label>
            <Checkbox.Root id={id} />
          </React.Fragment>
        ))}
      </div>,
    );

    screen.getAllByRole('checkbox').forEach((checkbox, index) => {
      expect(checkbox).toHaveAttribute(
        'aria-labelledby',
        screen.getByText(`Label ${ids[index]}`).id,
      );
    });
  });

  it('builds the label index only when several controls look up in one task', async () => {
    function Test({ count, tick }: { count: number; tick: number }) {
      return (
        <div>
          {Array.from({ length: count }, (_, index) => (
            <label key={index}>
              <Checkbox.Root data-tick={tick} />
              Label {index}
            </label>
          ))}
        </div>
      );
    }

    const { setProps } = await render(<Test count={1} tick={0} />);
    const querySelectorAll = vi.spyOn(document, 'querySelectorAll');
    const labelQueries = () =>
      querySelectorAll.mock.calls.filter(([selector]) => selector === 'label');

    await setProps({ count: 1, tick: 1 });
    expect(labelQueries()).toHaveLength(0);
    expect(screen.getByRole('checkbox')).toHaveAttribute(
      'aria-labelledby',
      screen.getByText('Label 0').id,
    );

    await setProps({ count: 3, tick: 2 });
    querySelectorAll.mockClear();
    await setProps({ count: 3, tick: 3 });
    expect(labelQueries()).toHaveLength(1);
    screen.getAllByRole('checkbox').forEach((checkbox, index) => {
      expect(checkbox).toHaveAttribute('aria-labelledby', screen.getByText(`Label ${index}`).id);
    });
  });

  it('keeps the label index when only text changes between lookups', async () => {
    function Row({ tick }: { tick: number }) {
      const ref = React.useRef<HTMLOutputElement>(null);
      useIsoLayoutEffect(() => {
        ref.current!.textContent = String(tick);
      }, [tick]);
      return (
        <div>
          <label>
            <Checkbox.Root />
            Label
          </label>
          <output ref={ref} />
        </div>
      );
    }

    function Test({ tick }: { tick: number }) {
      return (
        <div>
          <Row tick={tick} />
          <Row tick={tick} />
          <Row tick={tick} />
          <Row tick={tick} />
        </div>
      );
    }

    const { setProps } = await render(<Test tick={0} />);
    const querySelectorAll = vi.spyOn(document, 'querySelectorAll');
    const labels = vi.spyOn(HTMLInputElement.prototype, 'labels', 'get');
    querySelectorAll.mockClear();
    labels.mockClear();

    await setProps({ tick: 1 });
    expect(labels).toHaveBeenCalledTimes(1);
    expect(querySelectorAll.mock.calls.filter(([selector]) => selector === 'label')).toHaveLength(
      1,
    );
  });

  it('picks up a label mounted by a synchronous re-render', async () => {
    function Test() {
      const [showLabel, setShowLabel] = React.useState(false);

      useIsoLayoutEffect(() => {
        setShowLabel(true);
      }, []);

      return (
        <div>
          {showLabel && <label htmlFor="control">Label</label>}
          <Checkbox.Root id="control" />
        </div>
      );
    }

    await render(<Test />);

    expect(screen.getByRole('checkbox')).toHaveAttribute(
      'aria-labelledby',
      screen.getByText('Label').id,
    );
  });

  it('uses a native label when Field registers the control id after mount', async () => {
    await render(
      <Field.Root>
        <Checkbox.Root id="control" />
        <label htmlFor="control">Label</label>
      </Field.Root>,
    );

    expect(screen.getByRole('checkbox')).toHaveAttribute(
      'aria-labelledby',
      screen.getByText('Label').id,
    );
  });

  it('keeps names distinct when a label is retargeted to another control', async () => {
    function Test({ preferred }: { preferred: string }) {
      return (
        <div>
          <label htmlFor={preferred}>Preferred</label>
          <label>
            <Checkbox.Root id="email" data-testid="email" />
            Email
          </label>
          <label>
            <Checkbox.Root id="sms" data-testid="sms" />
            SMS
          </label>
        </div>
      );
    }

    const { setProps } = await render(<Test preferred="email" />);
    expect(screen.getByTestId('email')).toHaveAccessibleName('Preferred');
    expect(screen.getByTestId('sms')).toHaveAccessibleName('SMS');

    await setProps({ preferred: 'sms' });
    expect(screen.getByTestId('email')).toHaveAccessibleName('Email');
    expect(screen.getByTestId('sms')).toHaveAccessibleName('Preferred');
  });

  it('updates when the label mounts and unmounts', async () => {
    const { setProps } = await render(<TestToggleLabel showLabel={false} />);
    const checkbox = screen.getByRole('checkbox');

    expect(checkbox).not.toHaveAttribute('aria-labelledby');

    await setProps({ showLabel: true });
    expect(checkbox).toHaveAttribute('aria-labelledby', screen.getByText('Label').id);

    await setProps({ showLabel: false });
    expect(checkbox).not.toHaveAttribute('aria-labelledby');
  });

  it.each<[string, React.ReactNode, (element: HTMLElement) => void]>([
    [
      'retargets a label',
      <label htmlFor="other" id="target-label">
        Target
      </label>,
      (element) => {
        element.querySelector('label')!.htmlFor = 'target';
      },
    ],
    [
      'inserts a label',
      null,
      (element) => {
        const label = document.createElement('label');
        label.htmlFor = 'target';
        label.id = 'target-label';
        element.append(label);
      },
    ],
    [
      'removes an element that shadows the control id',
      <React.Fragment>
        <span id="target" />
        <label htmlFor="target" id="target-label">
          Target
        </label>
      </React.Fragment>,
      (element) => {
        element.querySelector('span')!.removeAttribute('id');
      },
    ],
    [
      'deletes an element that shadows the control id',
      <React.Fragment>
        <span id="target" />
        <label htmlFor="target" id="target-label">
          Target
        </label>
      </React.Fragment>,
      (element) => {
        element.querySelector('span')?.remove();
      },
    ],
  ])(
    'picks up a sibling layout effect that %s between two lookups',
    async (_, children, mutate) => {
      function Mutate() {
        const ref = React.useRef<HTMLDivElement>(null);
        useIsoLayoutEffect(() => {
          mutate(ref.current!);
        }, []);
        return <div ref={ref}>{children}</div>;
      }

      await render(
        <div>
          <Checkbox.Root id="zero" />
          <Checkbox.Root id="first" />
          <Mutate />
          <Checkbox.Root id="target" data-testid="target" />
        </div>,
      );

      expect(screen.getByTestId('target')).toHaveAttribute('aria-labelledby', 'target-label');
    },
  );

  it('rebuilds the index for controls looked up after a mutation in the same commit', async () => {
    function Retarget() {
      useIsoLayoutEffect(() => {
        document.getElementById('late-label')!.setAttribute('for', 'third');
      }, []);
      return null;
    }

    // The first lookup reads `labels`, so the index is built by the second one before the mutation.
    await render(
      <div>
        <Checkbox.Root id="zero" />
        <Checkbox.Root id="first" />
        <Retarget />
        <Checkbox.Root id="second" />
        <Checkbox.Root id="third" data-testid="third" />
        <label id="late-label" htmlFor="elsewhere">
          Late
        </label>
      </div>,
    );

    expect(screen.getByTestId('third')).toHaveAttribute('aria-labelledby', 'late-label');
  });

  it('picks up a sibling layout effect that makes an earlier wrapped input unlabelable', async () => {
    function HideInput() {
      useIsoLayoutEffect(() => {
        document.getElementById('before')!.setAttribute('type', 'hidden');
      }, []);
      return null;
    }

    await render(
      <div>
        <Checkbox.Root id="zero" />
        <Checkbox.Root id="first" />
        <label>
          <input id="before" />
          <HideInput />
          <Checkbox.Root data-testid="target" />
          Label
        </label>
      </div>,
    );

    expect(screen.getByTestId('target')).toHaveAttribute(
      'aria-labelledby',
      screen.getByText('Label').id,
    );
  });

  it('uses a detached root label that is attached later', async () => {
    function Test() {
      const ref = React.useRef<HTMLDivElement>(null);
      const [label] = React.useState(() => {
        const element = document.createElement('label');
        element.textContent = 'Label';
        return element;
      });

      useIsoLayoutEffect(() => {
        ref.current!.append(label);
      }, [label]);

      return <div ref={ref}>{ReactDOM.createPortal(<Checkbox.Root />, label)}</div>;
    }

    // Strict Mode re-runs the effects after the label is attached, which would hide a miss.
    await render(<Test />, { strict: false });

    const label = screen.getByText('Label');
    expect(label.id).not.toBe('');
    expect(screen.getByRole('checkbox')).toHaveAttribute('aria-labelledby', label.id);
  });

  // Chromium and WebKit return an empty `labels` list for controls in disconnected trees, which React 19
  // reaches by rewriting `input.type` on every update.
  it.skipIf(isJSDOM)(
    'keeps the label of a control in a disconnected tree across re-renders',
    async () => {
      const container = document.createElement('div');

      await render(
        <div>
          {ReactDOM.createPortal(
            <label>
              <Checkbox.Root data-testid="target" />
              Label
            </label>,
            container,
          )}
        </div>,
      );

      const label = container.querySelector('label')!;
      expect(label.id).not.toBe('');
      expect(container.querySelector('[data-testid="target"]')).toHaveAttribute(
        'aria-labelledby',
        label.id,
      );
    },
  );

  it('uses an explicit label in a detached tree that is attached later', async () => {
    const container = document.createElement('div');

    function Test() {
      const ref = React.useRef<HTMLDivElement>(null);

      useIsoLayoutEffect(() => {
        ref.current!.append(container);
      }, []);

      return (
        <div ref={ref}>
          {ReactDOM.createPortal(
            <React.Fragment>
              <Checkbox.Root id="control" />
              <label htmlFor="control">Label</label>
            </React.Fragment>,
            container,
          )}
        </div>
      );
    }

    // Strict Mode re-runs the effects after the container is attached, which would hide a miss.
    await render(<Test />, { strict: false });

    const label = screen.getByText('Label');
    expect(label.id).not.toBe('');
    expect(screen.getByRole('checkbox')).toHaveAttribute('aria-labelledby', label.id);
  });

  it('only uses labels in the same shadow root', async () => {
    const host = document.createElement('div');
    const container = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(container);
    document.body.append(host);

    try {
      await render(
        <div>
          <label htmlFor="outside">Outside</label>
          {ReactDOM.createPortal(
            <React.Fragment>
              <label htmlFor="inside">Inside</label>
              <Checkbox.Root id="inside" data-testid="inside" />
              <Checkbox.Root id="outside" data-testid="outside" />
            </React.Fragment>,
            container,
          )}
        </div>,
      );

      const inside = container.querySelector('[data-testid="inside"]');
      const outside = container.querySelector('[data-testid="outside"]');
      const label = container.querySelector('label');

      expect(inside).toHaveAttribute('aria-labelledby', label?.id);
      expect(outside).not.toHaveAttribute('aria-labelledby');
    } finally {
      host.remove();
    }
  });
});

function TestToggleLabel({ showLabel }: { showLabel: boolean }) {
  return (
    <div>
      <Checkbox.Root id="control" />
      {showLabel && <label htmlFor="control">Label</label>}
    </div>
  );
}
