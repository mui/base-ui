'use client';
import { Menu } from '@base-ui/react/menu';
import menuDemoStyles from 'docs/src/app/(docs)/react/components/menu/demos/submenu/css-modules/index.module.css';
import popupStyles from '../popups/shared.module.css';
import type { BenchmarkVariant } from '../performance/utils/benchmark';
import PerformanceBenchmark from '../performance/utils/benchmark';
import styles from '../performance/performance.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const MENU_ITEM_COUNT = 50;
const TRIGGER_ID = 'menu-open-benchmark-trigger';

const menuItems = Array.from({ length: MENU_ITEM_COUNT }, (_, i) => ({
  label: `Menu Item ${i + 1}`,
  index: i + 1,
}));

/** Lets the harness open the menu from outside once it has mounted. */
const menuHandle = Menu.createHandle();

function BaseUIMenu() {
  return (
    <Menu.Root handle={menuHandle}>
      <Menu.Trigger handle={menuHandle} id={TRIGGER_ID} className={styles.TriggerButton}>
        Menu
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          sideOffset={8}
          positionMethod="fixed"
          collisionAvoidance={{ side: 'none' }}
          className={menuDemoStyles.Positioner}
        >
          <Menu.Popup className={`${menuDemoStyles.Popup} ${styles.NoAnimationPopup}`}>
            <Menu.Arrow className={popupStyles.Arrow} />
            <div className={popupStyles.MenuList}>
              {menuItems.map((item) => (
                <Menu.Item
                  key={item.index}
                  onClick={() => console.log(`Clicked ${item.label}`)}
                  className={menuDemoStyles.Item}
                >
                  {item.label}
                </Menu.Item>
              ))}
            </div>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const variants: BenchmarkVariant[] = [
  {
    key: 'base',
    label: 'Base UI Menu',
    render: () => <BaseUIMenu />,
    interact: () => menuHandle.open(TRIGGER_ID),
  },
];

export default function MenuOpenPerfExperiment() {
  return (
    <div className={styles.Container}>
      <ExperimentHeader align="start" title="Menu open performance">
        Each run mounts a closed menu, opens it and measures how long the page takes to settle with{' '}
        {MENU_ITEM_COUNT} items.
      </ExperimentHeader>
      <PerformanceBenchmark variants={variants} />
    </div>
  );
}
