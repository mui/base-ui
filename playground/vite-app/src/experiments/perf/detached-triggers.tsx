import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Tooltip } from '@base-ui/react/tooltip';
import { Popover } from '@base-ui/react/popover';
import { Dialog } from '@base-ui/react/dialog';
import { PreviewCard } from '@base-ui/react/preview-card';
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

const rowMenuHandle = Menu.createHandle<RowData>();
const genericTooltipHandle = Tooltip.createHandle<RowData>();
const rowPopoverHandle = Popover.createHandle<RowData>();
const rowDialogHandle = Dialog.createHandle<RowData>();
const rowPreviewCardHandle = PreviewCard.createHandle<RowData>();

export default function PerfExperiment() {
  const [settings, setSettings] = usePersistedSettings();

  return (
    <div className={styles.container}>
      <h1>Initial render performance - detached triggers</h1>
      <SettingsPanel settings={settings} onChange={setSettings} />
      <PerformanceBenchmark>
        <TestComponent settings={settings} />
      </PerformanceBenchmark>
    </div>
  );
}

function TestComponent(props: { settings: Settings }) {
  const { renderMenu, renderTooltip, renderPopover, renderDialog, renderPreviewCard } =
    props.settings;
  return (
    <div>
      <div className={styles.rows}>
        {rows.map((row) => (
          <div key={row.index} className={styles.row}>
            <span className={styles.label}>{row.label}</span>
            <span className={styles.actions}>
              {renderDialog && (
                <Dialog.Trigger
                  handle={rowDialogHandle}
                  payload={row}
                  className={styles.button}
                  data-id={row.index}
                >
                  Dialog
                </Dialog.Trigger>
              )}
              {renderMenu && (
                <Menu.Trigger
                  handle={rowMenuHandle}
                  payload={row}
                  className={styles.button}
                  data-id={row.index}
                >
                  Menu
                </Menu.Trigger>
              )}
              {renderPopover && (
                <Popover.Trigger
                  handle={rowPopoverHandle}
                  payload={row}
                  className={styles.button}
                  data-id={row.index}
                >
                  Popover
                </Popover.Trigger>
              )}

              {renderPreviewCard && (
                <PreviewCard.Trigger
                  handle={rowPreviewCardHandle}
                  payload={row}
                  className={styles.button}
                  href="#"
                  data-id={row.index}
                  onClick={(event) => event.preventDefault()}
                >
                  Preview Card
                </PreviewCard.Trigger>
              )}
              {renderTooltip && (
                <Tooltip.Trigger
                  handle={genericTooltipHandle}
                  payload={row}
                  className={styles.button}
                  data-id={row.index}
                >
                  Tooltip
                </Tooltip.Trigger>
              )}
            </span>
          </div>
        ))}
      </div>
      {renderDialog && <StyledDialog />}
      {renderMenu && <StyledMenu />}
      {renderPopover && <StyledPopover />}
      {renderPreviewCard && <StyledPreviewCard />}
      {renderTooltip && <StyledTooltip />}
    </div>
  );
}

function StyledMenu() {
  return (
    <Menu.Root handle={rowMenuHandle}>
      {({ payload: rowData }) => (
        <Menu.Portal>
          <Menu.Positioner sideOffset={8} className={menuDemoStyles.Positioner}>
            <Menu.Popup className={menuDemoStyles.Popup}>
              <Menu.Arrow className={popupStyles.Arrow} />
              {rowData && (
                <React.Fragment>
                  {menuItems.map((item) => (
                    <Menu.Item
                      key={item.index}
                      onClick={() => console.log(`Clicked ${item.label} for ${rowData.label}`)}
                      className={menuDemoStyles.Item}
                    >
                      {item.label} for {rowData.label}
                    </Menu.Item>
                  ))}
                </React.Fragment>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      )}
    </Menu.Root>
  );
}

function StyledPopover() {
  return (
    <Popover.Root handle={rowPopoverHandle}>
      {({ payload: rowData }) => (
        <Popover.Portal>
          <Popover.Positioner sideOffset={8} className={popoverDemoStyles.Positioner}>
            <Popover.Popup className={popoverDemoStyles.Popup}>
              <Popover.Arrow className={popupStyles.Arrow} />
              {rowData && <div>Popover for {rowData.label}</div>}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      )}
    </Popover.Root>
  );
}

function StyledTooltip() {
  return (
    <Tooltip.Root handle={genericTooltipHandle}>
      {({ payload: rowData }) =>
        rowData ? (
          <Tooltip.Portal>
            <Tooltip.Positioner sideOffset={10}>
              <Tooltip.Popup className={tooltipDemoStyles.Popup}>
                <Tooltip.Arrow className={popupStyles.Arrow} />
                Tooltip for {rowData.label}
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        ) : null
      }
    </Tooltip.Root>
  );
}

function StyledDialog() {
  return (
    <Dialog.Root handle={rowDialogHandle}>
      {({ payload: rowData }) =>
        rowData ? (
          <Dialog.Portal>
            <Dialog.Backdrop className={dialogDemoStyles.Backdrop} />
            <Dialog.Popup className={dialogDemoStyles.Popup}>
              <Dialog.Title className={dialogDemoStyles.Title}>Dialog</Dialog.Title>
              <Dialog.Description className={dialogDemoStyles.Description}>
                Dialog content for {rowData.label}
              </Dialog.Description>
              <div className={dialogDemoStyles.Actions}>
                <Dialog.Close className={dialogDemoStyles.Button}>Close</Dialog.Close>
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        ) : null
      }
    </Dialog.Root>
  );
}

function StyledPreviewCard() {
  return (
    <PreviewCard.Root handle={rowPreviewCardHandle}>
      {({ payload: rowData }) =>
        rowData ? (
          <PreviewCard.Portal>
            <PreviewCard.Positioner sideOffset={8} className={previewCardDemoStyles.Positioner}>
              <PreviewCard.Popup className={previewCardDemoStyles.Popup}>
                <PreviewCard.Arrow className={popupStyles.Arrow} />
                <div
                  className={previewCardDemoStyles.PopupContent}
                  style={{ width: 'max-content' }}
                >
                  <p className={previewCardDemoStyles.Summary}>Preview for {rowData.label}</p>
                </div>
              </PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        ) : null
      }
    </PreviewCard.Root>
  );
}
