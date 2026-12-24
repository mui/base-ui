import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';

function Radios(props: { name: string; values: string[] }) {
  return props.values.map((value, index) => (
    <label key={value}>
      <input type="radio" name={props.name} defaultChecked={index === 1} />
      {value}
    </label>
  ));
}

export default function RadioGroups() {
  const inPopover = new URLSearchParams(window.location.search).has('popover');
  const Component = inPopover ? Popover : Dialog;
  const popup = (
    <Component.Popup style={{ position: 'fixed', top: 80, left: 80 }}>
      <Component.Title>Filters</Component.Title>
      <Radios name="size" values={['Small', 'Medium', 'Large']} />
      <input aria-label="Search" />
      <Radios name="color" values={['Red', 'Green', 'Blue']} />
    </Component.Popup>
  );
  return (
    <div>
      <Component.Root>
        <Component.Trigger>Filter</Component.Trigger>
        <Component.Portal>
          {inPopover ? <Popover.Positioner>{popup}</Popover.Positioner> : popup}
        </Component.Portal>
      </Component.Root>
      <button type="button">Next</button>
    </div>
  );
}
