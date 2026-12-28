'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import styles from './index.module.css';

export default function ExampleMenuDrilldown() {
  const [speed, setSpeed] = React.useState('1');
  const [quality, setQuality] = React.useState('auto');
  const [subtitles, setSubtitles] = React.useState(true);

  return (
    <Menu.Root>
      <Menu.Trigger className={styles.Button}>
        Settings <CaretDownIcon />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={styles.Positioner} sideOffset={8} align="start">
          <Menu.Popup className={styles.Popup}>
            <Menu.Viewport className={styles.Viewport}>
              <Menu.CheckboxItem
                className={styles.Item}
                checked={subtitles}
                onCheckedChange={setSubtitles}
                closeOnClick={false}
              >
                <span>Subtitles</span>
                <span className={styles.Meta}>{subtitles ? 'On' : 'Off'}</span>
              </Menu.CheckboxItem>

              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={styles.SubmenuTrigger}>
                  <span>Playback speed</span>
                  <span className={styles.Meta}>
                    {speed === '1' ? 'Normal' : `${speed}x`}
                    <CaretRightIcon />
                  </span>
                </Menu.SubmenuTrigger>
                <Menu.SubmenuPanel className={styles.Panel}>
                  <Menu.SubmenuBack className={styles.BackItem}>
                    <CaretLeftIcon />
                    <span>Playback speed</span>
                  </Menu.SubmenuBack>
                  <Menu.Separator className={styles.Separator} />
                  <Menu.RadioGroup value={speed} onValueChange={setSpeed}>
                    {['0.5', '0.75', '1', '1.25', '1.5', '2'].map((value) => (
                      <Menu.RadioItem
                        key={value}
                        className={styles.RadioItem}
                        value={value}
                        closeOnClick={false}
                      >
                        <Menu.RadioItemIndicator className={styles.RadioItemIndicator}>
                          <CheckIcon />
                        </Menu.RadioItemIndicator>
                        <span className={styles.RadioItemText}>
                          {value === '1' ? 'Normal' : `${value}x`}
                        </span>
                      </Menu.RadioItem>
                    ))}
                  </Menu.RadioGroup>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>

              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={styles.SubmenuTrigger}>
                  <span>Quality</span>
                  <span className={styles.Meta}>
                    {quality === 'auto' ? 'Auto' : quality}
                    <CaretRightIcon />
                  </span>
                </Menu.SubmenuTrigger>
                <Menu.SubmenuPanel className={styles.Panel}>
                  <Menu.SubmenuBack className={styles.BackItem}>
                    <CaretLeftIcon />
                    <span>Quality</span>
                  </Menu.SubmenuBack>
                  <Menu.Separator className={styles.Separator} />
                  <Menu.RadioGroup value={quality} onValueChange={setQuality}>
                    {['auto', '1080p', '720p', '480p'].map((value) => (
                      <Menu.RadioItem
                        key={value}
                        className={styles.RadioItem}
                        value={value}
                        closeOnClick={false}
                      >
                        <Menu.RadioItemIndicator className={styles.RadioItemIndicator}>
                          <CheckIcon />
                        </Menu.RadioItemIndicator>
                        <span className={styles.RadioItemText}>
                          {value === 'auto' ? 'Auto' : value}
                        </span>
                      </Menu.RadioItem>
                    ))}
                  </Menu.RadioGroup>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Viewport>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function CaretDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="M12 6H4l4 4.5z" />
    </svg>
  );
}

function CaretRightIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="M6 12V4l4.5 4z" />
    </svg>
  );
}

function CaretLeftIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="M10 12V4L5.5 8z" />
    </svg>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" {...props}>
      <path d="M2.5 6.5L5 9l4.5-6" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}
