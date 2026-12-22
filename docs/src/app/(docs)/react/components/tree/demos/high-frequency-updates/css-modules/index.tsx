'use client';
import * as React from 'react';
import { Switch } from '@base-ui/react/switch';
import { Tree } from '@base-ui/react/tree';
import styles from './index.module.css';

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
    <div className={styles.Container}>
      <div className={styles.Toolbar}>
        <button type="button" className={styles.Button} onClick={toggleLive}>
          {live ? 'Stop live updates' : 'Start live updates'}
        </button>
        <label className={styles.SwitchLabel}>
          <Switch.Root checked={throttled} onCheckedChange={setThrottled} className={styles.Switch}>
            <Switch.Thumb className={styles.Thumb} />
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
        <Tree.List aria-label="Service traffic" className={styles.Tree}>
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
      className={styles.Item}
      // The item is named by its label, so the rate goes in its description.
      aria-describedby={requestsId}
    >
      <Tree.Summary className={styles.Summary}>
        <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
          <ChevronIcon />
        </Tree.ItemExpansionTrigger>
        <Tree.ItemGroupIndicator className={styles.GroupIndicator}>
          <FolderIcon />
        </Tree.ItemGroupIndicator>
        <span className={styles.Label}>{item.label}</span>
      </Tree.Summary>
      <span id={requestsId} className={styles.Requests}>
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
    <div className={styles.Rates}>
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
