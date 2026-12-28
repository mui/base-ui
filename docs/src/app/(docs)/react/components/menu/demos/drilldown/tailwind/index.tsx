'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';

export default function ExampleMenuDrilldown() {
  const [speed, setSpeed] = React.useState('1');
  const [quality, setQuality] = React.useState('auto');
  const [subtitles, setSubtitles] = React.useState(true);

  return (
    <Menu.Root>
      <Menu.Trigger className="flex h-8 items-center justify-center gap-1.5 rounded-none border border-neutral-950 bg-white pr-2 pl-3 text-sm leading-none font-normal whitespace-nowrap text-neutral-950 select-none hover:not-data-disabled:bg-neutral-100 active:not-data-disabled:bg-neutral-200 data-pressed:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white dark:hover:not-data-disabled:bg-neutral-800 dark:active:not-data-disabled:bg-neutral-700 dark:data-pressed:bg-neutral-800 dark:focus-visible:outline-white">
        Settings <CaretDownIcon />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="outline-hidden" sideOffset={8} align="start">
          <Menu.Popup className={popupClass}>
            <Menu.Viewport className={viewportClass}>
              <Menu.CheckboxItem
                className={itemClass}
                checked={subtitles}
                onCheckedChange={setSubtitles}
                closeOnClick={false}
              >
                <span>Subtitles</span>
                <span className="text-neutral-500 in-data-highlighted:text-inherit dark:text-neutral-400">
                  {subtitles ? 'On' : 'Off'}
                </span>
              </Menu.CheckboxItem>

              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={itemClass}>
                  <span>Playback speed</span>
                  <span className="flex items-center gap-1 text-neutral-500 in-data-highlighted:text-inherit dark:text-neutral-400">
                    {speed === '1' ? 'Normal' : `${speed}x`}
                    <CaretRightIcon />
                  </span>
                </Menu.SubmenuTrigger>
                <Menu.SubmenuPanel className="outline-hidden">
                  <Menu.SubmenuBack className={backItemClass}>
                    <CaretLeftIcon />
                    <span>Playback speed</span>
                  </Menu.SubmenuBack>
                  <Menu.Separator className="mx-1 my-1 h-px bg-neutral-950 dark:bg-white" />
                  <Menu.RadioGroup value={speed} onValueChange={setSpeed}>
                    {['0.5', '0.75', '1', '1.25', '1.5', '2'].map((value) => (
                      <Menu.RadioItem
                        key={value}
                        className={radioItemClass}
                        value={value}
                        closeOnClick={false}
                      >
                        <Menu.RadioItemIndicator className="col-start-1 flex items-center">
                          <CheckIcon />
                        </Menu.RadioItemIndicator>
                        <span className="col-start-2">
                          {value === '1' ? 'Normal' : `${value}x`}
                        </span>
                      </Menu.RadioItem>
                    ))}
                  </Menu.RadioGroup>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>

              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={itemClass}>
                  <span>Quality</span>
                  <span className="flex items-center gap-1 text-neutral-500 in-data-highlighted:text-inherit dark:text-neutral-400">
                    {quality === 'auto' ? 'Auto' : quality}
                    <CaretRightIcon />
                  </span>
                </Menu.SubmenuTrigger>
                <Menu.SubmenuPanel className="outline-hidden">
                  <Menu.SubmenuBack className={backItemClass}>
                    <CaretLeftIcon />
                    <span>Quality</span>
                  </Menu.SubmenuBack>
                  <Menu.Separator className="mx-1 my-1 h-px bg-neutral-950 dark:bg-white" />
                  <Menu.RadioGroup value={quality} onValueChange={setQuality}>
                    {['auto', '1080p', '720p', '480p'].map((value) => (
                      <Menu.RadioItem
                        key={value}
                        className={radioItemClass}
                        value={value}
                        closeOnClick={false}
                      >
                        <Menu.RadioItemIndicator className="col-start-1 flex items-center">
                          <CheckIcon />
                        </Menu.RadioItemIndicator>
                        <span className="col-start-2">{value === 'auto' ? 'Auto' : value}</span>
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

const popupClass =
  'relative h-[var(--popup-height,auto)] w-[var(--popup-width,auto)] min-w-56 origin-[var(--transform-origin)] overflow-hidden border border-neutral-950 bg-white text-neutral-950 shadow-[0.25rem_0.25rem_0] shadow-black/12 outline-hidden transition-[scale,opacity,width,height] duration-[100ms,100ms,180ms,180ms] ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 dark:border-white dark:bg-neutral-950 dark:text-white dark:shadow-none';
const viewportClass =
  'relative overflow-hidden py-1 [&_[data-current]]:w-full [&_[data-current]]:transition-[transform,opacity] [&_[data-current]]:duration-180 [&_[data-previous]]:w-full [&_[data-previous]]:transition-[transform,opacity] [&_[data-previous]]:duration-180 data-[activation-direction=right]:[&_[data-current][data-starting-style]]:translate-x-1/4 data-[activation-direction=right]:[&_[data-current][data-starting-style]]:opacity-0 data-[activation-direction=right]:[&_[data-previous][data-ending-style]]:-translate-x-1/4 data-[activation-direction=right]:[&_[data-previous][data-ending-style]]:opacity-0 data-[activation-direction=left]:[&_[data-current][data-starting-style]]:-translate-x-1/4 data-[activation-direction=left]:[&_[data-current][data-starting-style]]:opacity-0 data-[activation-direction=left]:[&_[data-previous][data-ending-style]]:translate-x-1/4 data-[activation-direction=left]:[&_[data-previous][data-ending-style]]:opacity-0';
const itemClass =
  "flex cursor-default items-center justify-between gap-4 px-4 py-2 text-sm leading-4 outline-hidden select-none data-highlighted:relative data-highlighted:z-0 data-highlighted:text-white data-highlighted:before:absolute data-highlighted:before:inset-x-1 data-highlighted:before:inset-y-0 data-highlighted:before:z-[-1] data-highlighted:before:bg-neutral-950 data-highlighted:before:content-[''] data-disabled:text-neutral-500 dark:data-highlighted:text-neutral-950 dark:data-highlighted:before:bg-white dark:data-disabled:text-neutral-400";
const backItemClass =
  "flex cursor-default items-center gap-2 px-4 py-2 text-sm leading-4 font-medium outline-hidden select-none data-highlighted:relative data-highlighted:z-0 data-highlighted:text-white data-highlighted:before:absolute data-highlighted:before:inset-x-1 data-highlighted:before:inset-y-0 data-highlighted:before:z-[-1] data-highlighted:before:bg-neutral-950 data-highlighted:before:content-[''] data-disabled:text-neutral-500 dark:data-highlighted:text-neutral-950 dark:data-highlighted:before:bg-white dark:data-disabled:text-neutral-400";
const radioItemClass =
  "grid cursor-default grid-cols-[0.75rem_1fr] items-center gap-2 px-4 py-2 text-sm leading-4 outline-hidden select-none data-highlighted:relative data-highlighted:z-0 data-highlighted:text-white data-highlighted:before:absolute data-highlighted:before:inset-x-1 data-highlighted:before:inset-y-0 data-highlighted:before:z-[-1] data-highlighted:before:bg-neutral-950 data-highlighted:before:content-[''] data-disabled:text-neutral-500 dark:data-highlighted:text-neutral-950 dark:data-highlighted:before:bg-white dark:data-disabled:text-neutral-400";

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
