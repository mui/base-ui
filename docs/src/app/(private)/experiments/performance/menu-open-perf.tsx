'use client';
import { Menu } from '@base-ui/react/menu';
import tooltipDemoStyles from 'docs/src/app/(docs)/react/components/tooltip/demos/hero/css-modules/index.module.css';
import menuDemoStyles from 'docs/src/app/(docs)/react/components/menu/demos/submenu/css-modules/index.module.css';
import type { BenchmarkVariant } from './utils/benchmark';
import PerformanceBenchmark from './utils/benchmark';
import styles from './performance.module.css';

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
          className={menuDemoStyles.Positioner}
        >
          <Menu.Popup className={`${menuDemoStyles.Popup} ${styles.NoAnimationPopup}`}>
            <Menu.Arrow className={tooltipDemoStyles.Arrow} />
            {menuItems.map((item) => (
              <Menu.Item
                key={item.index}
                onClick={() => console.log(`Clicked ${item.label}`)}
                className={menuDemoStyles.Item}
              >
                {item.label}
              </Menu.Item>
            ))}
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
      <h1>Menu open performance</h1>
      <p className={styles.Intro}>
        Measures how long a Menu with {MENU_ITEM_COUNT} items takes to open. Each measurement mounts
        the menu closed and lets it settle, then opens it and times how long the page keeps
        changing.
      </p>
      <PerformanceBenchmark variants={variants} />
    </div>
  );
}
