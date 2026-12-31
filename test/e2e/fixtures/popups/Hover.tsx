import { Tooltip } from '@base-ui/react/tooltip';

export default function Hover() {
  const params = new URLSearchParams(window.location.search);
  const offset = Number(params.get('offset'));
  const focus = params.has('focus');
  return (
    <div style={{ height: '300vh', padding: 200 }}>
      <Tooltip.Root>
        <Tooltip.Trigger
          style={{ width: 100, height: 32 }}
          delay={focus ? 10000 : 0}
          closeOnClick={!focus}
          closeDelay={150}
        >
          Help
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="bottom" sideOffset={offset}>
            <Tooltip.Popup style={{ width: 200, height: 80 }}>More information</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
      {focus && <button type="button">Next</button>}
    </div>
  );
}
