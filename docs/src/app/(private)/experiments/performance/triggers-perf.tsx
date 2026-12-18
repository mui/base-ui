'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Tooltip } from '@base-ui/react/tooltip';
import { Popover } from '@base-ui/react/popover';
import { Dialog } from '@base-ui/react/dialog';
import { PreviewCard } from '@base-ui/react/preview-card';
import {
  DropdownMenu as RadixDropdownMenu,
  Tooltip as RadixTooltip,
  Popover as RadixPopover,
  Dialog as RadixDialog,
  HoverCard as RadixHoverCard,
} from 'radix-ui';
import menuDemoStyles from 'docs/src/app/(docs)/react/components/menu/demos/submenu/css-modules/index.module.css';
import tooltipDemoStyles from 'docs/src/app/(docs)/react/components/tooltip/demos/hero/css-modules/index.module.css';
import popoverDemoStyles from 'docs/src/app/(docs)/react/components/popover/demos/_index.module.css';
import dialogDemoStyles from 'docs/src/app/(docs)/react/components/dialog/demos/_index.module.css';
import previewCardDemoStyles from 'docs/src/app/(docs)/react/components/preview-card/demos/index.module.css';
import popupStyles from '../popups/shared.module.css';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import type { BenchmarkVariant } from './utils/benchmark';
import PerformanceBenchmark from './utils/benchmark';
import styles from './performance.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

interface Settings {
  renderDialog: boolean;
  renderMenu: boolean;
  renderPopover: boolean;
  renderPreviewCard: boolean;
  renderTooltip: boolean;
}

interface RowData {
  label: string;
  index: number;
}

const ROW_COUNT = 500;
const MENU_ITEM_COUNT = 50;

const rows: RowData[] = Array.from({ length: ROW_COUNT }, (_, i) => ({
  label: `Row ${i + 1}`,
  index: i + 1,
}));

const menuItems = Array.from({ length: MENU_ITEM_COUNT }, (_, i) => ({
  label: `Menu Item ${i + 1}`,
  index: i + 1,
}));

const rowMenuHandle = Menu.createHandle<RowData>();
const rowTooltipHandle = Tooltip.createHandle<RowData>();
const rowPopoverHandle = Popover.createHandle<RowData>();
const rowDialogHandle = Dialog.createHandle<RowData>();
const rowPreviewCardHandle = PreviewCard.createHandle<RowData>();

/* -----------------------------------------------------------------
 * Base UI — contained triggers (a Root per row)
 * ----------------------------------------------------------------- */

function ContainedRowMenu({ rowData }: { rowData: RowData }) {
  return (
    <Menu.Root>
      <Menu.Trigger className={styles.TriggerButton}>Menu</Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} className={menuDemoStyles.Positioner}>
          <Menu.Popup className={menuDemoStyles.Popup}>
            <Menu.Arrow className={popupStyles.Arrow} />
            <div className={popupStyles.MenuList}>
              {menuItems.map((item) => (
                <Menu.Item
                  key={item.index}
                  onClick={() => console.log(`Clicked ${item.label} for ${rowData.label}`)}
                  className={menuDemoStyles.Item}
                >
                  {item.label} for {rowData.label}
                </Menu.Item>
              ))}
            </div>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ContainedRowPopover({ rowData }: { rowData: RowData }) {
  return (
    <Popover.Root>
      <Popover.Trigger className={styles.TriggerButton}>Popover</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} className={popoverDemoStyles.Positioner}>
          <Popover.Popup className={popoverDemoStyles.Popup}>
            <Popover.Arrow className={popupStyles.Arrow} />
            <div>Popover for {rowData.label}</div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ContainedRowTooltip({ rowData }: { rowData: RowData }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger className={styles.TriggerButton}>Tooltip</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner sideOffset={10}>
          <Tooltip.Popup className={tooltipDemoStyles.Popup}>
            <Tooltip.Arrow className={popupStyles.Arrow} />
            Tooltip for {rowData.label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function ContainedRowDialog({ rowData }: { rowData: RowData }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={styles.TriggerButton}>Dialog</Dialog.Trigger>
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
    </Dialog.Root>
  );
}

function ContainedRowPreviewCard({ rowData }: { rowData: RowData }) {
  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger href="#" className={styles.TriggerButton}>
        Preview Card
      </PreviewCard.Trigger>
      <PreviewCard.Portal>
        <PreviewCard.Positioner sideOffset={8} className={previewCardDemoStyles.Positioner}>
          <PreviewCard.Popup className={previewCardDemoStyles.Popup}>
            <PreviewCard.Arrow className={popupStyles.Arrow} />
            <div className={styles.PreviewCardContent}>
              <p className={previewCardDemoStyles.Summary}>Preview card for {rowData.label}</p>
            </div>
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

function ContainedTriggers() {
  const { settings } = useExperimentSettings<Settings>();
  const { renderMenu, renderTooltip, renderPopover, renderPreviewCard, renderDialog } = settings;
  return (
    <div className={styles.Rows}>
      {rows.map((row) => (
        <div key={row.index} className={styles.Row}>
          <span className={styles.RowLabel}>{row.label}</span>
          <span className={styles.Actions}>
            {renderDialog && <ContainedRowDialog rowData={row} />}
            {renderMenu && <ContainedRowMenu rowData={row} />}
            {renderPopover && <ContainedRowPopover rowData={row} />}
            {renderPreviewCard && <ContainedRowPreviewCard rowData={row} />}
            {renderTooltip && <ContainedRowTooltip rowData={row} />}
          </span>
        </div>
      ))}
    </div>
  );
}

/* -----------------------------------------------------------------
 * Base UI — detached triggers (single Root + handles)
 * ----------------------------------------------------------------- */

function DetachedMenuPopup() {
  return (
    <Menu.Root handle={rowMenuHandle}>
      {({ payload: rowData }) => (
        <Menu.Portal>
          <Menu.Positioner sideOffset={8} className={menuDemoStyles.Positioner}>
            <Menu.Popup className={menuDemoStyles.Popup}>
              <Menu.Arrow className={popupStyles.Arrow} />
              <div className={popupStyles.MenuList}>
                {rowData &&
                  menuItems.map((item) => (
                    <Menu.Item
                      key={item.index}
                      onClick={() => console.log(`Clicked ${item.label} for ${rowData.label}`)}
                      className={menuDemoStyles.Item}
                    >
                      {item.label} for {rowData.label}
                    </Menu.Item>
                  ))}
              </div>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      )}
    </Menu.Root>
  );
}

function DetachedTooltipPopup() {
  return (
    <Tooltip.Root handle={rowTooltipHandle}>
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

function DetachedPopoverPopup() {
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

function DetachedDialogPopup() {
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

function DetachedPreviewCardPopup() {
  return (
    <PreviewCard.Root handle={rowPreviewCardHandle}>
      {({ payload: rowData }) =>
        rowData ? (
          <PreviewCard.Portal>
            <PreviewCard.Positioner sideOffset={8} className={previewCardDemoStyles.Positioner}>
              <PreviewCard.Popup className={previewCardDemoStyles.Popup}>
                <PreviewCard.Arrow className={popupStyles.Arrow} />
                <div className={styles.PreviewCardContent}>
                  <p className={previewCardDemoStyles.Summary}>Preview card for {rowData.label}</p>
                </div>
              </PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        ) : null
      }
    </PreviewCard.Root>
  );
}

function DetachedTriggers() {
  const { settings } = useExperimentSettings<Settings>();
  const { renderMenu, renderTooltip, renderPopover, renderPreviewCard, renderDialog } = settings;
  return (
    <React.Fragment>
      <div className={styles.Rows}>
        {rows.map((row) => (
          <div key={row.index} className={styles.Row}>
            <span className={styles.RowLabel}>{row.label}</span>
            <span className={styles.Actions}>
              {renderDialog && (
                <Dialog.Trigger
                  handle={rowDialogHandle}
                  payload={row}
                  className={styles.TriggerButton}
                >
                  Dialog
                </Dialog.Trigger>
              )}
              {renderMenu && (
                <Menu.Trigger handle={rowMenuHandle} payload={row} className={styles.TriggerButton}>
                  Menu
                </Menu.Trigger>
              )}
              {renderPopover && (
                <Popover.Trigger
                  handle={rowPopoverHandle}
                  payload={row}
                  className={styles.TriggerButton}
                >
                  Popover
                </Popover.Trigger>
              )}
              {renderPreviewCard && (
                <PreviewCard.Trigger
                  handle={rowPreviewCardHandle}
                  payload={row}
                  href="#"
                  className={styles.TriggerButton}
                >
                  Preview Card
                </PreviewCard.Trigger>
              )}
              {renderTooltip && (
                <Tooltip.Trigger
                  handle={rowTooltipHandle}
                  payload={row}
                  className={styles.TriggerButton}
                >
                  Tooltip
                </Tooltip.Trigger>
              )}
            </span>
          </div>
        ))}
      </div>
      {renderDialog && <DetachedDialogPopup />}
      {renderMenu && <DetachedMenuPopup />}
      {renderPopover && <DetachedPopoverPopup />}
      {renderPreviewCard && <DetachedPreviewCardPopup />}
      {renderTooltip && <DetachedTooltipPopup />}
    </React.Fragment>
  );
}

/* -----------------------------------------------------------------
 * Radix — baseline
 * ----------------------------------------------------------------- */

function RadixRowMenu({ rowData }: { rowData: RowData }) {
  return (
    <RadixDropdownMenu.Root>
      <RadixDropdownMenu.Trigger className={styles.TriggerButton}>Menu</RadixDropdownMenu.Trigger>
      <RadixDropdownMenu.Portal>
        <RadixDropdownMenu.Content sideOffset={8} className={menuDemoStyles.Popup}>
          <RadixDropdownMenu.Arrow className={styles.RadixArrow} />
          <div className={popupStyles.MenuList}>
            {menuItems.map((item) => (
              <RadixDropdownMenu.Item
                key={item.index}
                onSelect={() => console.log(`Clicked ${item.label} for ${rowData.label}`)}
                className={menuDemoStyles.Item}
              >
                {item.label} for {rowData.label}
              </RadixDropdownMenu.Item>
            ))}
          </div>
        </RadixDropdownMenu.Content>
      </RadixDropdownMenu.Portal>
    </RadixDropdownMenu.Root>
  );
}

function RadixRowPopover({ rowData }: { rowData: RowData }) {
  return (
    <RadixPopover.Root>
      <RadixPopover.Trigger className={styles.TriggerButton}>Popover</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content sideOffset={8} className={popoverDemoStyles.Popup}>
          <RadixPopover.Arrow className={styles.RadixArrow} />
          <div>Details for {rowData.label}</div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}

function RadixRowTooltip({ rowData }: { rowData: RowData }) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger className={styles.TriggerButton}>Tooltip</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content sideOffset={10} className={tooltipDemoStyles.Popup}>
          <RadixTooltip.Arrow className={styles.RadixArrow} />
          Tooltip for {rowData.label}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}

function RadixRowDialog({ rowData }: { rowData: RowData }) {
  return (
    <RadixDialog.Root>
      <RadixDialog.Trigger className={styles.TriggerButton}>Dialog</RadixDialog.Trigger>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={dialogDemoStyles.Backdrop} />
        <RadixDialog.Content className={dialogDemoStyles.Popup}>
          <RadixDialog.Title className={dialogDemoStyles.Title}>Dialog</RadixDialog.Title>
          <RadixDialog.Description className={dialogDemoStyles.Description}>
            Dialog content for {rowData.label}
          </RadixDialog.Description>
          <div className={dialogDemoStyles.Actions}>
            <RadixDialog.Close className={dialogDemoStyles.Button}>Close</RadixDialog.Close>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

function RadixRowPreviewCard({ rowData }: { rowData: RowData }) {
  return (
    <RadixHoverCard.Root>
      <RadixHoverCard.Trigger href="#" className={styles.TriggerButton}>
        Preview Card
      </RadixHoverCard.Trigger>
      <RadixHoverCard.Portal>
        <RadixHoverCard.Content sideOffset={8} className={previewCardDemoStyles.Popup}>
          <RadixHoverCard.Arrow className={styles.RadixArrow} />
          <div className={styles.PreviewCardContent}>
            <p className={previewCardDemoStyles.Summary}>Preview card for {rowData.label}</p>
          </div>
        </RadixHoverCard.Content>
      </RadixHoverCard.Portal>
    </RadixHoverCard.Root>
  );
}

function RadixTriggers() {
  const { settings } = useExperimentSettings<Settings>();
  const { renderMenu, renderTooltip, renderPopover, renderPreviewCard, renderDialog } = settings;
  return (
    <RadixTooltip.Provider>
      <div className={styles.Rows}>
        {rows.map((row) => (
          <div key={row.index} className={styles.Row}>
            <span className={styles.RowLabel}>{row.label}</span>
            <span className={styles.Actions}>
              {renderDialog && <RadixRowDialog rowData={row} />}
              {renderMenu && <RadixRowMenu rowData={row} />}
              {renderPopover && <RadixRowPopover rowData={row} />}
              {renderPreviewCard && <RadixRowPreviewCard rowData={row} />}
              {renderTooltip && <RadixRowTooltip rowData={row} />}
            </span>
          </div>
        ))}
      </div>
    </RadixTooltip.Provider>
  );
}

/* -----------------------------------------------------------------
 * Page
 * ----------------------------------------------------------------- */

const variants: BenchmarkVariant[] = [
  {
    key: 'base-contained',
    label: 'Base UI — contained triggers',
    render: () => <ContainedTriggers />,
  },
  {
    key: 'base-detached',
    label: 'Base UI — detached triggers',
    render: () => <DetachedTriggers />,
  },
  { key: 'radix', label: 'Radix', render: () => <RadixTriggers /> },
];

export default function TriggersPerfExperiment() {
  const { settings } = useExperimentSettings<Settings>();
  // Samples are only comparable within one set of toggles, so the harness resets when it changes.
  const workloadKey = [
    settings.renderDialog,
    settings.renderMenu,
    settings.renderPopover,
    settings.renderPreviewCard,
    settings.renderTooltip,
  ].join(',');

  return (
    <div className={styles.Container}>
      <ExperimentHeader align="start" title="Trigger rendering performance">
        Each variant renders {ROW_COUNT} rows × up to 5 components (Dialog / Menu / Popover /
        Preview Card / Tooltip). Use the sidebar settings to toggle which components are rendered
        across all variants. Changing a toggle clears the recorded results.
      </ExperimentHeader>
      <PerformanceBenchmark variants={variants} workloadKey={workloadKey} />
    </div>
  );
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  renderDialog: {
    type: 'boolean',
    default: true,
    label: 'Render Dialog',
  },
  renderMenu: {
    type: 'boolean',
    default: true,
    label: 'Render Menu',
  },
  renderPopover: {
    type: 'boolean',
    default: true,
    label: 'Render Popover',
  },
  renderPreviewCard: {
    type: 'boolean',
    default: true,
    label: 'Render Preview Card',
  },
  renderTooltip: {
    type: 'boolean',
    default: true,
    label: 'Render Tooltip',
  },
};
