'use client';
import * as React from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { Slider } from '@base-ui/react/slider';
import drawerStyles from '../../../(docs)/react/components/drawer/demos/hero/css-modules/index.module.css';
import styles from './slider.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function DrawerSliderExperiment() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Slider in a drawer">
        Drag the slider toward the right edge and check that the drawer stays in place.
      </ExperimentHeader>
      <div className={styles.Root}>
        <Drawer.Root swipeDirection="right">
          <Drawer.Trigger className={drawerStyles.Button}>Open drawer</Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Backdrop className={drawerStyles.Backdrop} />
            <Drawer.Viewport className={drawerStyles.Viewport}>
              <Drawer.Popup className={drawerStyles.Popup}>
                <Drawer.Title className={drawerStyles.Title}>Slider in Drawer</Drawer.Title>
                <Drawer.Description className={drawerStyles.Description}>
                  Adjust the value using the slider below.
                </Drawer.Description>
                <div className={styles.SliderSection}>
                  <Slider.Root min={0} max={100} step={1}>
                    <Slider.Control className={styles.SliderControl}>
                      <Slider.Track className={styles.SliderTrack}>
                        <Slider.Indicator className={styles.SliderIndicator} />
                        <Slider.Thumb aria-label="Value" className={styles.SliderThumb} />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </div>
                <div className={drawerStyles.Actions}>
                  <Drawer.Close className={drawerStyles.Button}>Close</Drawer.Close>
                </div>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </div>
    </React.Fragment>
  );
}
