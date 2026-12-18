import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import shared from './shared.module.css';
import styles from './popups-transform-origin.module.css';
import type { Side } from '../../../../../../packages/react/src/internals/useAnchorPositioning';
import { ExperimentHeader } from '../_components/ExperimentHeader';

function Popover({ side }: { side: Side }) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger className={shared.Button}>{side}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner side={side} sideOffset={20}>
          <PopoverPrimitive.Popup className={styles.Popup} />
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function PopoverWithArrow({ side }: { side: Side }) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger className={shared.Button}>{side}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner side={side} sideOffset={20}>
          <PopoverPrimitive.Popup className={styles.Popup}>
            <PopoverPrimitive.Arrow className={styles.Arrow} />
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function ShiftSide({ side }: { side: Side }) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger className={shared.Button}>{side}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          side={side}
          sideOffset={20}
          collisionAvoidance={{ side: 'shift' }}
        >
          <PopoverPrimitive.Popup
            className={styles.Popup}
            style={{ height: 600, maxHeight: 'var(--available-height)' }}
          />
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export default function PopupTransformOrigin() {
  return (
    <div className={shared.Stack}>
      <ExperimentHeader align="start" title="Popup transform origin">
        Open each popover and compare how it scales from the center of the anchor or the arrow tip.
      </ExperimentHeader>
      <div className={shared.Row}>
        <Popover side="top" />
        <Popover side="right" />
        <Popover side="bottom" />
        <Popover side="left" />
      </div>
      <h2>With arrow</h2>
      <div className={shared.Row}>
        <PopoverWithArrow side="top" />
        <PopoverWithArrow side="right" />
        <PopoverWithArrow side="bottom" />
        <PopoverWithArrow side="left" />
      </div>
      <h2>Shift side</h2>
      <div className={shared.Row}>
        <ShiftSide side="top" />
        <ShiftSide side="bottom" />
      </div>
    </div>
  );
}
