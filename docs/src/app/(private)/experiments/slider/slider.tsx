'use client';
import { Slider } from '@base-ui/react/slider';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import styles from './slider.module.css';
import verticalStyles from './vertical.module.css';
import smallStyles from './small.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

interface Settings extends Record<string, boolean> {}

export const settingsMetadata: SettingsMetadata<Settings> = {
  rtl: {
    type: 'boolean',
    label: 'RTL',
    default: false,
  },
};

function DelayUntilRepeat() {
  // small numeric range with a small number of steps
  return (
    <Slider.Root
      defaultValue={0}
      min={0}
      max={5}
      step={1}
      className={styles.Root}
      aria-labelledby="label-5"
    >
      <span className={smallStyles.Label} id="label-5">
        Delay until repeat
      </span>
      <Slider.Control className={styles.Control}>
        <Slider.Track className={smallStyles.Track}>
          <span className={smallStyles.Mark} />
          <span className={smallStyles.Mark} />
          <span className={smallStyles.Mark} />
          <span className={smallStyles.Mark} />
          <span className={smallStyles.Mark} />
          <span className={smallStyles.Mark} />
          <Slider.Thumb
            /* getAriaValueText could be used so more meaningful values are announced  */
            className={smallStyles.Thumb}
          />
        </Slider.Track>
      </Slider.Control>
      <small className={smallStyles.Small}>Long</small>
      <small className={smallStyles.Small}>Short</small>
    </Slider.Root>
  );
}

function Volume() {
  return (
    <Slider.Root
      defaultValue={0}
      min={0}
      max={100}
      step={1}
      className={styles.Root}
      aria-labelledby="label-1"
    >
      <span id="label-1">Volume</span>
      <Slider.Value />
      <Slider.Control className={styles.Control}>
        <Slider.Track className={styles.Track}>
          <Slider.Indicator className={styles.Indicator} />
          <Slider.Thumb className={styles.Thumb} />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

function Brightness() {
  return (
    <Slider.Root
      defaultValue={0}
      min={0}
      max={100}
      step={1}
      className={verticalStyles.Root}
      aria-labelledby="label-2"
      orientation="vertical"
    >
      <Slider.Value />
      <Slider.Control className={verticalStyles.Control}>
        <Slider.Track className={verticalStyles.Track}>
          <Slider.Indicator className={styles.Indicator} />
          <Slider.Thumb className={styles.Thumb} />
        </Slider.Track>
      </Slider.Control>
      <span id="label-2">Brightness</span>
    </Slider.Root>
  );
}

function PriceRange() {
  return (
    <Slider.Root
      defaultValue={[500, 1200]}
      min={100}
      max={2000}
      step={1}
      minStepsBetweenValues={1}
      className={styles.Root}
      aria-labelledby="label-3"
      format={{
        style: 'currency',
        currency: 'EUR',
      }}
      locale="de-DE"
      style={{ width: '18rem' }}
    >
      <span id="label-3">Price Range</span>
      <Slider.Value />
      <Slider.Control className={styles.Control}>
        <Slider.Track className={styles.Track}>
          <Slider.Indicator className={styles.Indicator} />
          <Slider.Thumb index={0} className={styles.Thumb} />
          <Slider.Thumb index={1} className={styles.Thumb} />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

function TemperatureRange() {
  return (
    <Slider.Root
      defaultValue={[20, 24]}
      min={10}
      max={32}
      step={0.5}
      orientation="vertical"
      className={verticalStyles.Root}
      aria-labelledby="label-4"
      format={{
        style: 'unit',
        unit: 'celsius',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }}
    >
      <Slider.Value />
      <Slider.Control className={verticalStyles.Control}>
        <Slider.Track className={verticalStyles.Track}>
          <Slider.Indicator className={styles.Indicator} />
          <Slider.Thumb index={0} className={styles.Thumb} />
          <Slider.Thumb index={1} className={styles.Thumb} />
        </Slider.Track>
      </Slider.Control>
      <span id="label-4">Temperature Range</span>
    </Slider.Root>
  );
}

export default function App() {
  const { settings } = useExperimentSettings<Settings>();
  const direction = settings.rtl ? 'rtl' : 'ltr';
  return (
    <DirectionProvider direction={direction}>
      <ExperimentHeader title="Slider ranges">
        Adjust the sliders with the keyboard, then switch to RTL in the sidebar and try again.
      </ExperimentHeader>
      <div dir={direction} className={styles.Experiment}>
        <DelayUntilRepeat />
        <Volume />
        <Brightness />
        <PriceRange />
        <TemperatureRange />
      </div>
    </DirectionProvider>
  );
}
