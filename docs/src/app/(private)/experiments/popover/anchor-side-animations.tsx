import { Popover } from '@base-ui/react/popover';
import shared from '../popups/shared.module.css';
import classes from './anchor-side-animations.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function AnchorSideAnimations() {
  return (
    <div className={classes.Experiment}>
      <ExperimentHeader title="Popover animation">
        Both popovers should flip below the trigger and slide up on first open.
      </ExperimentHeader>
      <Popover.Root>
        <Popover.Trigger className={shared.Button}>transition</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="top">
            <Popover.Popup className={classes.Popup} data-type="transition" />
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>

      <Popover.Root>
        <Popover.Trigger className={shared.Button}>animation</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="top">
            <Popover.Popup className={classes.Popup} data-type="animation" />
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
