import { DropdownMenu, Tooltip, Popover, Dialog, HoverCard } from 'radix-ui';
import menuDemoStyles from 'docs/src/app/(docs)/react/components/menu/demos/submenu/css-modules/index.module.css';
import popupStyles from 'docs/src/app/(private)/experiments/popups/shared.module.css';
import tooltipDemoStyles from 'docs/src/app/(docs)/react/components/tooltip/demos/hero/css-modules/index.module.css';
import popoverDemoStyles from 'docs/src/app/(docs)/react/components/popover/demos/_index.module.css';
import dialogDemoStyles from 'docs/src/app/(docs)/react/components/dialog/demos/_index.module.css';
import previewCardDemoStyles from 'docs/src/app/(docs)/react/components/preview-card/demos/index.module.css';
import PerformanceBenchmark from './utils/benchmark';
import { SettingsPanel, usePersistedSettings } from './SettingsPanel';
import type { Settings } from './SettingsPanel';
import styles from './perf.module.css';

interface RowData {
  label: string;
  index: number;
}

interface RowProps {
  rowData: RowData;
}

const rowCount = 500;
const menuItemCount = 50;

const rows = Array.from({ length: rowCount }).map((_, i) => ({
  label: `Row ${i + 1}`,
  index: i + 1,
}));

const menuItems = Array.from({ length: menuItemCount }).map((_, i) => ({
  label: `Menu Item ${i + 1}`,
  index: i + 1,
}));

export default function PerfExperiment() {
  const [settings, setSettings] = usePersistedSettings();

  return (
    <div className={styles.container}>
      <h1>Initial render performance - Radix</h1>
      <SettingsPanel settings={settings} onChange={setSettings} />
      <PerformanceBenchmark>
        <Tooltip.Provider>
          <TestComponent settings={settings} />
        </Tooltip.Provider>
      </PerformanceBenchmark>
    </div>
  );
}

function TestComponent(props: { settings: Settings }) {
  const { renderMenu, renderTooltip, renderPopover, renderDialog, renderPreviewCard } =
    props.settings;
  return (
    <div className={styles.rows}>
      {rows.map((row) => (
        <div key={row.index} className={styles.row}>
          <span className={styles.label}>{row.label}</span>
          <span className={styles.actions}>
            {renderDialog && <StyledDialog rowData={row} />}
            {renderMenu && <StyledMenu rowData={row} />}
            {renderPopover && <StyledPopover rowData={row} />}
            {renderPreviewCard && <StyledHoverCard rowData={row} />}
            {renderTooltip && <StyledTooltip rowData={row} />}
          </span>
        </div>
      ))}
    </div>
  );
}

function StyledMenu({ rowData }: RowProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={styles.button} data-id={rowData.index}>
        Menu
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={8} className={menuDemoStyles.Popup}>
          <DropdownMenu.Arrow className={styles.radixArrow} />
          <div className={popupStyles.MenuList}>
            {menuItems.map((item) => (
              <DropdownMenu.Item
                key={item.index}
                onSelect={() => console.log(`Clicked ${item.label} for ${rowData.label}`)}
                className={menuDemoStyles.Item}
              >
                {item.label} for {rowData.label}
              </DropdownMenu.Item>
            ))}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function StyledPopover({ rowData }: RowProps) {
  return (
    <Popover.Root>
      <Popover.Trigger className={styles.button} data-id={rowData.index}>
        Popover
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content sideOffset={8} className={popoverDemoStyles.Popup}>
          <Popover.Arrow className={styles.radixArrow} />
          {rowData && <div>Details for {rowData.label}</div>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function StyledTooltip({ rowData }: RowProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger className={styles.button} data-id={rowData.index}>
        Tooltip
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={10} className={tooltipDemoStyles.Popup}>
          <Tooltip.Arrow className={styles.radixArrow} />
          Tooltip for {rowData.label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function StyledDialog({ rowData }: RowProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={styles.button} data-id={rowData.index}>
        Dialog
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={dialogDemoStyles.Backdrop} />
        <Dialog.Content className={dialogDemoStyles.Popup}>
          <Dialog.Title className={dialogDemoStyles.Title}>Dialog</Dialog.Title>
          <Dialog.Description className={dialogDemoStyles.Description}>
            Dialog content for {rowData.label}
          </Dialog.Description>
          <div className={dialogDemoStyles.Actions}>
            <Dialog.Close className={dialogDemoStyles.Button}>Close</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function StyledHoverCard({ rowData }: RowProps) {
  return (
    <HoverCard.Root>
      <HoverCard.Trigger
        className={styles.button}
        href="#"
        data-id={rowData.index}
        onClick={(event) => event.preventDefault()}
      >
        Preview Card
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content sideOffset={8} className={previewCardDemoStyles.Popup}>
          <HoverCard.Arrow className={styles.radixArrow} />
          <div className={previewCardDemoStyles.PopupContent} style={{ width: 'max-content' }}>
            <p className={previewCardDemoStyles.Summary}>Preview for {rowData.label}</p>
          </div>
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}
