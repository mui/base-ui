import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@mui/internal-test-utils';
import { Checkbox } from '@base-ui/react/checkbox';
import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Switch } from '@base-ui/react/switch';
import { createRenderer } from '#test-utils';

describe('useAriaLabelledBy', () => {
  const { render } = createRenderer();

  it('shares one document search across controls with explicit ids and no matching labels', async () => {
    const query = vi.spyOn(document, 'querySelector');
    const queryAll = vi.spyOn(document, 'querySelectorAll');

    await render(
      <div>
        <label htmlFor="other">Other</label>
        <Switch.Root id="email">Email</Switch.Root>
        <Switch.Root id="sms">SMS</Switch.Root>
        <Switch.Root id="push">Push</Switch.Root>
      </div>,
    );

    const searches = [...query.mock.calls, ...queryAll.mock.calls].filter(([selector]) =>
      selector.startsWith('label[for'),
    );
    expect(searches).toHaveLength(1);
    expect(screen.getByRole('switch', { name: 'SMS' })).not.toHaveAttribute('aria-labelledby');
  });

  it.each([
    { name: 'mounts', initialTarget: null },
    { name: 'changes its target', initialTarget: 'other' },
  ])('finds a label that $name between synchronous commits', async ({ initialTarget }) => {
    function App() {
      const [target, setTarget] = React.useState<string | null>('original');
      return (
        <div>
          {target && <label htmlFor={target}>Notifications</label>}
          <Switch.Root id="sms" />
          <button
            type="button"
            onClick={() => {
              ReactDOM.flushSync(() => setTarget(initialTarget));
              ReactDOM.flushSync(() => setTarget('sms'));
            }}
          >
            Update
          </button>
        </div>
      );
    }

    await render(<App />);
    const control = screen.getByRole('switch');
    expect(control).not.toHaveAttribute('aria-labelledby');
    fireEvent.click(screen.getByRole('button'));
    expect(control).toHaveAccessibleName('Notifications');
  });

  it('keeps names distinct when a keyed row is prepended and control ids follow position', async () => {
    function List({ rows }: { rows: string[] }) {
      return rows.map((row, index) => (
        <div key={row}>
          <label htmlFor={`item-${index}`}>{row}</label>
          <Switch.Root id={`item-${index}`} data-testid={row} />
        </div>
      ));
    }

    const { setProps } = await render(<List rows={['Email']} />);
    expect(screen.getByTestId('Email')).toHaveAccessibleName('Email');

    await setProps({ rows: ['SMS', 'Email'] });
    expect(screen.getByTestId('SMS')).toHaveAccessibleName('SMS');
    expect(screen.getByTestId('Email')).toHaveAccessibleName('Email');

    await setProps({ rows: ['Push', 'SMS', 'Email'] });
    expect(screen.getByTestId('Push')).toHaveAccessibleName('Push');
    expect(screen.getByTestId('SMS')).toHaveAccessibleName('SMS');
    expect(screen.getByTestId('Email')).toHaveAccessibleName('Email');
  });

  it('keeps names distinct when a prepended label has an explicit id', async () => {
    function List({ rows }: { rows: { name: string; labelId?: string }[] }) {
      return rows.map((row, index) => (
        <div key={row.name}>
          <label htmlFor={`item-${index}`} id={row.labelId}>
            {row.name}
          </label>
          <Switch.Root id={`item-${index}`} data-testid={row.name} />
        </div>
      ));
    }

    const { setProps } = await render(<List rows={[{ name: 'Email' }]} />);
    expect(screen.getByTestId('Email')).toHaveAccessibleName('Email');

    await setProps({ rows: [{ name: 'SMS', labelId: 'item-0-label' }, { name: 'Email' }] });
    expect(screen.getByTestId('SMS')).toHaveAccessibleName('SMS');
    expect(screen.getByTestId('Email')).toHaveAccessibleName('Email');
  });

  it('follows distant labels when they are pointed at other controls', async () => {
    function App({ first, second }: { first: string; second: string }) {
      return (
        <div>
          <div>
            <div>
              <Switch.Root id="a" data-testid="a" />
            </div>
          </div>
          <div>
            <div>
              <Switch.Root id="b" data-testid="b" />
            </div>
          </div>
          <label htmlFor={first}>First</label>
          <label htmlFor={second}>Second</label>
        </div>
      );
    }

    const { setProps } = await render(<App first="a" second="b" />);
    expect(screen.getByTestId('a')).toHaveAccessibleName('First');
    expect(screen.getByTestId('b')).toHaveAccessibleName('Second');

    await setProps({ first: 'b', second: 'a' });
    expect(screen.getByTestId('a')).toHaveAccessibleName('Second');
    expect(screen.getByTestId('b')).toHaveAccessibleName('First');
  });

  it('uses the first of several distant labels when one is prepended', async () => {
    function App() {
      const [prepended, setPrepended] = React.useState(false);
      return (
        <div>
          {prepended && <label htmlFor="email">Email alerts</label>}
          <label htmlFor="email">Optional</label>
          <div>
            <Switch.Root id="email" />
          </div>
          <button type="button" onClick={() => setPrepended(true)}>
            Prepend
          </button>
        </div>
      );
    }

    await render(<App />);
    const control = screen.getByRole('switch');
    expect(control).toHaveAccessibleName('Optional');

    fireEvent.click(screen.getByRole('button'));
    expect(control).toHaveAccessibleName('Email alerts');
  });

  it.each([
    { name: 'Checkbox', Component: Checkbox.Root, role: 'checkbox', props: {} },
    { name: 'Radio', Component: Radio.Root, role: 'radio', props: { value: 'a' } },
    { name: 'Switch', Component: Switch.Root, role: 'switch', props: {} },
  ])(
    'finds a distant label for a generated id read from the inputRef of $name',
    async ({ Component, role, props }) => {
      const Control = Component as React.ComponentType<{
        inputRef: React.Ref<HTMLInputElement>;
      }>;

      function App() {
        const [input, setInput] = React.useState<HTMLInputElement | null>(null);
        return (
          <div>
            <label htmlFor={input?.id}>Wi-Fi</label>
            <div>
              <Control {...props} inputRef={setInput} />
            </div>
          </div>
        );
      }

      await render(<App />);
      expect(screen.getByRole(role)).toHaveAccessibleName('Wi-Fi');
    },
  );

  it('keeps names distinct when a label moves to a new control and its old control gets another', async () => {
    function App({ items }: { items: string[] }) {
      return (
        <div>
          {items.map((item, index) => (
            // Reuses the label elements by position.
            <label key={index} htmlFor={item}>
              {item}
            </label>
          ))}
          {items.map((item) => (
            <Switch.Root key={item} id={item} />
          ))}
        </div>
      );
    }

    const { setProps } = await render(<App items={['A']} />);
    expect(screen.getByRole('switch')).toHaveAccessibleName('A');

    await setProps({ items: ['B', 'A'] });

    const [first, second] = screen.getAllByRole('switch');
    expect(first).toHaveAccessibleName('B');
    expect(second).toHaveAccessibleName('A');
  });

  it('ignores a wrapping label that points at another control', async () => {
    await render(
      <div>
        <label htmlFor="other">
          Other
          <Switch.Root id="own" />
        </label>
        <input id="other" />
      </div>,
    );

    expect(screen.getByRole('switch')).not.toHaveAttribute('aria-labelledby');
    expect(screen.getByRole('textbox')).toHaveAccessibleName('Other');
  });

  it('uses a wrapping label whose `htmlFor` matches no element', async () => {
    await render(
      <label htmlFor="missing">
        Name
        <Switch.Root name="missing" />
      </label>,
    );

    expect(screen.getByRole('switch')).toHaveAccessibleName('Name');
  });

  it.each([
    { name: 'in a sibling branch', id: 'own', depth: 0 },
    { name: 'far from the control', id: 'own', depth: 3 },
    { name: 'when the id looks generated', id: 'base-ui-notifications', depth: 0 },
    { name: 'when the id needs escaping', id: 'items["a\\b"]', depth: 0 },
  ])('finds a label $name', async ({ id, depth }) => {
    let control = <Switch.Root id={id} />;
    for (let i = 0; i < depth; i += 1) {
      control = <div>{control}</div>;
    }

    await render(
      <div>
        <div>
          <label htmlFor={id}>Email</label>
        </div>
        <div>{control}</div>
      </div>,
    );

    expect(screen.getByRole('switch')).toHaveAccessibleName('Email');
  });

  it('names every control inside a wrapping label', async () => {
    await render(
      <label>
        Both
        <Switch.Root />
        <Switch.Root />
      </label>,
    );

    const [first, second] = screen.getAllByRole('switch');
    expect(first).toHaveAccessibleName('Both');
    expect(second).toHaveAccessibleName('Both');
  });

  it.each([
    { name: 'adjacent', wrap: (control: React.ReactNode) => control },
    { name: 'distant', wrap: (control: React.ReactNode) => <div>{control}</div> },
  ])('prefers the $name labels of grouped radios to a label around the group', async ({ wrap }) => {
    await render(
      <label>
        Color
        <button type="button">Help</button>
        <RadioGroup>
          {wrap(<Radio.Root value="red" id="red" />)}
          <label htmlFor="red">Red</label>
          {wrap(<Radio.Root value="green" id="green" />)}
          <label htmlFor="green">Green</label>
        </RadioGroup>
      </label>,
    );

    const [first, second] = screen.getAllByRole('radio');
    expect(first).toHaveAccessibleName('Red');
    expect(second).toHaveAccessibleName('Green');
  });

  it('keeps the text of radios inside a label around the group as their name', async () => {
    await render(
      <label>
        Color
        <button type="button">Help</button>
        <RadioGroup>
          <Radio.Root value="red">Red</Radio.Root>
          <Radio.Root value="green">Green</Radio.Root>
        </RadioGroup>
      </label>,
    );

    const [first, second] = screen.getAllByRole('radio');
    expect(first).toHaveAccessibleName('Red');
    expect(second).toHaveAccessibleName('Green');
  });

  it('uses a wrapping label that is not the direct parent', async () => {
    await render(
      <label>
        Wi-Fi
        <div>
          <Switch.Root />
        </div>
      </label>,
    );

    expect(screen.getByRole('switch')).toHaveAccessibleName('Wi-Fi');
  });

  it('does not search the document for a generated id without an inputRef', async () => {
    const queryAll = vi.spyOn(document, 'querySelectorAll');

    await render(<Switch.Root>Email</Switch.Root>);

    const searches = queryAll.mock.calls.filter(([selector]) => selector.startsWith('label[for'));
    expect(searches).toHaveLength(0);
    expect(screen.getByRole('switch')).toHaveAccessibleName('Email');
  });

  it('does not use the label of another control with the same id', async () => {
    await render(
      <div>
        <label htmlFor="duplicate">Email</label>
        <Switch.Root id="duplicate" />
        <Switch.Root id="duplicate" />
      </div>,
    );

    const [first, second] = screen.getAllByRole('switch');
    expect(first).toHaveAccessibleName('Email');
    expect(second).not.toHaveAttribute('aria-labelledby');
  });
});
