'use client';
import * as React from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { drawerPath } from './geometry/drawer-path';
import { resolveSheetLayout, SHEET_GAP } from './geometry/layout';
import type { SheetLayout } from './geometry/layout';
import styles from './SafariEdgeSheet.module.css';

function useSafariSheetLayout(probes: HTMLDivElement | null, enabled: boolean) {
  const [layout, setLayout] = React.useState<SheetLayout | null>(null);
  const frame = useAnimationFrame();

  useIsoLayoutEffect(() => {
    if (!enabled || !probes) {
      setLayout(null);
      return undefined;
    }

    const win = probes.ownerDocument.defaultView;
    const viewport = win?.visualViewport;
    const [small, large] = probes.children;
    if (!win || !viewport || !small || !large) {
      return undefined;
    }

    const read = () => {
      const { screen, navigator } = win;
      setLayout(
        resolveSheetLayout(
          { width: screen.width, height: screen.height, dpr: win.devicePixelRatio },
          {
            userAgent: navigator.userAgent,
            portrait: win.matchMedia('(orientation: portrait)').matches,
            smallViewportHeight: small.getBoundingClientRect().height,
            largeViewportHeight: large.getBoundingClientRect().height,
            viewportWidth: win.innerWidth,
            scale: viewport.scale,
            standalone:
              ('standalone' in navigator && navigator.standalone === true) ||
              !win.matchMedia('(display-mode: browser)').matches,
            visualViewportHeight: viewport.height,
            visualViewportOffsetTop: viewport.offsetTop,
          },
        ),
      );
    };

    const scheduleRead = () => frame.request(read);
    read();
    const cleanups = [
      addEventListener(win, 'resize', scheduleRead),
      addEventListener(win, 'pageshow', scheduleRead),
      addEventListener(viewport, 'resize', scheduleRead),
      addEventListener(viewport, 'scroll', scheduleRead),
    ];
    return () => {
      frame.cancel();
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [enabled, frame, probes]);

  return layout;
}

function SheetSurface(props: { popup: HTMLDivElement | null; layout: SheetLayout | null }) {
  const { popup, layout } = props;
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  useIsoLayoutEffect(() => {
    if (!popup || layout?.kind !== 'edge') {
      return undefined;
    }

    const read = () => {
      const width = popup.offsetWidth;
      const height = popup.offsetHeight;
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    };

    read();
    const observer = new ResizeObserver(read);
    observer.observe(popup);
    return () => observer.disconnect();
  }, [layout?.kind, popup]);

  const path =
    layout?.kind === 'edge' ? drawerPath(size.width, size.height, layout.profile, SHEET_GAP) : '';
  return path ? (
    <svg className={styles.Contour} viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden>
      <path d={path} />
    </svg>
  ) : (
    <div className={styles.FallbackSurface} aria-hidden />
  );
}

export function SafariEdgeSheet() {
  const [enabled, setEnabled] = React.useState(true);
  const [probes, setProbes] = React.useState<HTMLDivElement | null>(null);
  const [popup, setPopup] = React.useState<HTMLDivElement | null>(null);
  const layout = useSafariSheetLayout(probes, enabled);
  const edge = layout?.kind === 'edge' ? layout : null;
  let anchor: number | undefined;
  if (edge) {
    anchor = edge.frameBottom;
  } else if (layout?.kind === 'keyboard') {
    anchor = layout.bottom;
  }
  const variables = {
    '--sheet-gap': `${SHEET_GAP}px`,
    '--sheet-anchor': anchor === undefined ? undefined : `${anchor}px`,
    '--sheet-toolbar-overlap': edge ? `${edge.toolbarOverlap}px` : undefined,
    '--sheet-toolbar-inset': edge ? `${edge.toolbarSideInset}px` : undefined,
  } as React.CSSProperties;

  return (
    <main className={styles.Page} data-safari-edge-sheet-page="">
      <div ref={setProbes} className={styles.Probes} aria-hidden>
        <div />
        <div />
      </div>
      <div className={styles.Intro}>
        <h1>Mobile Safari drawer</h1>
        <p>
          Let the sheet extend under Safari’s toolbar while the content and actions stay above it.
        </p>
        <label className={styles.Option}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Use Safari screen alignment
        </label>
        <p className={styles.Status}>
          {edge ? `Detected Safari layout: ${edge.mode}` : 'Using the viewport-contained drawer'}
        </p>
        <Drawer.Root swipeDirection="down">
          <Drawer.Trigger className={styles.Button}>Open drawer</Drawer.Trigger>
          <Drawer.Portal className={edge ? styles.EdgePortal : undefined}>
            <Drawer.Backdrop
              className={styles.Backdrop}
              data-safari-edge={edge ? '' : undefined}
              style={variables}
            />
            <Drawer.Viewport
              className={styles.Viewport}
              data-safari-edge={edge ? '' : undefined}
              style={variables}
            >
              <Drawer.Popup className={styles.Popup} ref={setPopup}>
                <SheetSurface layout={layout} popup={popup} />
                <header className={styles.Header}>
                  <div className={styles.Handle} aria-hidden />
                  <Drawer.Title className={styles.Title}>Share link</Drawer.Title>
                </header>
                <Drawer.Content className={styles.Content}>
                  <Drawer.Description>
                    Choose who can open this link, and add an optional note.
                  </Drawer.Description>
                  <label className={styles.Field}>
                    Link access
                    <select defaultValue="invited">
                      <option value="invited">Invited people only</option>
                      <option value="anyone">Anyone with the link</option>
                    </select>
                  </label>
                  <label className={styles.Field}>
                    Note
                    <input type="text" placeholder="Add a note" />
                  </label>
                </Drawer.Content>
                <footer className={styles.Footer}>
                  <Drawer.Close className={styles.Button}>Done</Drawer.Close>
                </footer>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </div>
    </main>
  );
}
