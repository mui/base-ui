'use client';
import * as React from 'react';
import { Switch } from '@base-ui/react/switch';
import { Tree } from '@base-ui/react/tree';

interface Service extends Tree.DefaultItem {
  requests?: number;
  children?: Service[];
}

const REGIONS = ['Europe', 'North America', 'Asia Pacific'];
const SERVICES = ['API', 'Auth', 'Search', 'Payments'];
const INSTANCES_PER_SERVICE = 50;

const items: Service[] = REGIONS.map((region) => ({
  value: region,
  label: region,
  children: SERVICES.map((service) => ({
    value: `${region}/${service}`,
    label: service,
    children: Array.from({ length: INSTANCES_PER_SERVICE }, (_, index) => ({
      value: `${region}/${service}/${index + 1}`,
      label: `Instance ${index + 1}`,
      requests: 100,
    })),
  })),
}));

const INSTANCE_VALUES = items.flatMap((region) =>
  region.children!.flatMap((service) => service.children!.map((instance) => instance.value)),
);

const formatter = new Intl.NumberFormat('en-US');

const NO_RATES = { updates: 0, commits: 0 };

const FEED_INTERVAL = 20;
const MESSAGES_PER_INTERVAL = 40;

const BUTTON_CLASS =
  'flex h-8 items-center justify-center gap-2 rounded-none border border-neutral-950 bg-white px-3 text-sm leading-none whitespace-nowrap font-normal text-neutral-950 select-none hover:bg-neutral-100 active:bg-neutral-200 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 dark:focus-visible:outline-white dark:border-white dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-800 dark:active:bg-neutral-700';

const SWITCH_CLASS =
  'relative after:absolute after:-inset-0.75 ' +
  'flex h-5 w-9 shrink-0 border border-neutral-950 bg-transparent p-0.5 transition-colors ' +
  'duration-150 ease-[ease] data-checked:bg-neutral-950 focus-visible:outline-2 ' +
  'focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-white ' +
  'dark:data-checked:bg-white dark:focus-visible:outline-white ' +
  'forced-colors:data-checked:bg-[color:Highlight]';

const THUMB_CLASS =
  'size-3.5 bg-neutral-950 transition-[translate,background-color] duration-150 ease-[ease] ' +
  'data-checked:translate-x-4 data-checked:bg-white dark:bg-white dark:data-checked:bg-neutral-950 ' +
  'forced-colors:bg-[color:CanvasText] forced-colors:data-checked:bg-[color:HighlightText]';

const ITEM_CLASS =
  'flex items-center gap-2 py-1 pe-2 select-none text-sm/[1.5] text-neutral-950 ' +
  'ps-[calc(0.5rem+1.5rem*(var(--tree-item-level)-1)+var(--leaf-offset))] ' +
  '[--leaf-offset:0rem] not-data-expandable:[--leaf-offset:3.25rem] ' +
  'hover:bg-neutral-100 ' +
  'data-selected:bg-neutral-200 focus-visible:outline-2 focus-visible:-outline-offset-1 ' +
  'focus-visible:outline-neutral-950 dark:text-white dark:hover:bg-neutral-800 ' +
  'dark:data-selected:bg-neutral-700 dark:focus-visible:outline-white ' +
  'border-s-2 border-transparent data-selected:border-neutral-950 dark:data-selected:border-white ' +
  'forced-colors:border-[color:Canvas] forced-colors:data-selected:border-[color:Highlight]';

const CONTROL_CLASS =
  'relative after:absolute after:-inset-0.5 ' +
  'inline-flex size-5 shrink-0 items-center justify-center border-0 bg-transparent p-0 ' +
  'text-neutral-500 focus-visible:outline-2 focus-visible:outline-neutral-950 ' +
  'dark:text-neutral-400 dark:focus-visible:outline-white [&_svg]:size-3';

export default function ExampleTreeHighFrequencyUpdates() {
  const actionsRef = React.useRef<Tree.Root.Actions<Service>>(null);
  const counts = React.useRef({ updates: 0, commits: 0 });
  const [live, setLive] = React.useState(false);
  const [throttled, setThrottled] = React.useState(true);

  React.useEffect(() => {
    if (!live) {
      return undefined;
    }
    const interval = setInterval(() => {
      for (let index = 0; index < MESSAGES_PER_INTERVAL; index += 1) {
        const value = INSTANCE_VALUES[Math.floor(Math.random() * INSTANCE_VALUES.length)];
        const requests = Math.round(50 + Math.random() * 100);
        // @highlight-start
        // Each message of the feed updates one instance in its own transaction.
        void actionsRef.current?.applyTransaction((transaction) => {
          transaction.update(value, { requests });
        });
        // @highlight-end
      }
      counts.current.updates += MESSAGES_PER_INTERVAL;
    }, FEED_INTERVAL);
    return () => clearInterval(interval);
  }, [live]);

  const toggleLive = () => {
    if (live) {
      // @highlight-start
      // Shows the latest traffic now rather than at the end of the window.
      actionsRef.current?.flushTransactions();
      // @highlight-end
    }
    setLive(!live);
  };

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex items-center gap-4">
        <button type="button" className={BUTTON_CLASS} onClick={toggleLive}>
          {live ? 'Stop live updates' : 'Start live updates'}
        </button>
        <label className="flex items-center gap-2 text-sm text-neutral-950 dark:text-white">
          <Switch.Root checked={throttled} onCheckedChange={setThrottled} className={SWITCH_CLASS}>
            <Switch.Thumb className={THUMB_CLASS} />
          </Switch.Root>
          Throttle
        </label>
      </div>
      <Tree.Root
        defaultItems={items}
        defaultExpandedValue={REGIONS}
        actionsRef={actionsRef}
        // @highlight-start @focus @padding 3
        transactionThrottle={throttled ? 250 : 0}
        // @highlight-end
        onItemsChange={() => {
          counts.current.commits += 1;
        }}
      >
        <Tree.List
          aria-label="Service traffic"
          className="box-content h-109 w-72 overflow-y-auto border border-neutral-200 bg-white p-1 text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        >
          {(item: Service) => <ServiceItem item={item} />}
        </Tree.List>
      </Tree.Root>
      <Rates live={live} counts={counts} />
    </div>
  );
}

function ServiceItem({ item }: { item: Service }) {
  const requestsId = React.useId();

  return (
    <Tree.Item
      value={item.value}
      className={ITEM_CLASS}
      // The item is named by its label, so the rate goes in its description.
      aria-describedby={requestsId}
    >
      <Tree.Summary className="flex min-w-0 flex-1 items-center gap-2">
        <Tree.ItemExpansionTrigger className={`${CONTROL_CLASS} data-expanded:[&_svg]:rotate-90`}>
          <ChevronIcon />
        </Tree.ItemExpansionTrigger>
        <Tree.ItemGroupIndicator className="inline-flex shrink-0 text-neutral-500 dark:text-neutral-400 [&_svg]:size-4">
          <FolderIcon />
        </Tree.ItemGroupIndicator>
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
          {item.label}
        </span>
      </Tree.Summary>
      <span
        id={requestsId}
        className="shrink-0 text-neutral-600 tabular-nums dark:text-neutral-300"
      >
        {formatter.format(getRequests(item))} req/s
      </span>
    </Tree.Item>
  );
}

/** An update also gives the parents of the item a new model, so their totals stay in sync. */
function getRequests(item: Service): number {
  return item.requests ?? item.children!.reduce((total, child) => total + getRequests(child), 0);
}

function Rates(props: {
  live: boolean;
  counts: React.RefObject<{ updates: number; commits: number }>;
}) {
  const { live, counts } = props;
  const [rates, setRates] = React.useState(NO_RATES);

  React.useEffect(() => {
    if (!live) {
      return undefined;
    }
    counts.current = { updates: 0, commits: 0 };
    const interval = setInterval(() => {
      setRates(counts.current);
      counts.current = { updates: 0, commits: 0 };
    }, 1000);
    return () => {
      clearInterval(interval);
      setRates(NO_RATES);
    };
  }, [live, counts]);

  return (
    <div className="flex justify-between self-stretch text-sm text-neutral-600 tabular-nums dark:text-neutral-300">
      <span>{formatter.format(rates.updates)} updates/s</span>
      <span>{formatter.format(rates.commits)} commits/s</span>
    </div>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M4.5 2 8.5 6l-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M1.5 4.5A1.5 1.5 0 0 1 3 3h3.4l1.8 1.7H13a1.5 1.5 0 0 1 1.5 1.5v5.3A1.5 1.5 0 0 1 13 13H3a1.5 1.5 0 0 1-1.5-1.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    </svg>
  );
}
