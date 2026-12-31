'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { useInterval } from '@base-ui/utils/useInterval';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range } from '@tanstack/react-virtual';
import { FilePicker } from './_components/FilePicker';
import classes from './listbox-examples.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ListboxExamplesExperiment() {
  return (
    <div className={classes.Page}>
      <ExperimentHeader title="Listbox examples">
        Try single and multiple selection with the keyboard and pointer.
      </ExperimentHeader>
      <div className={classes.Bento}>
        <Tile
          className={classes.FilePickerTile}
          mode="opt-in multiple, activateOnFocus"
          title={<h2 className={classes.TileTitle}>File picker</h2>}
        >
          <FilePicker />
        </Tile>
        <Inbox />
        <LabelFilter />
        <TimeSlots />
        <ColumnPicker />
        <PlanPicker />
        <AccentColor />
        <Reactions />
        <FileBrowser />
        <LogStream />
        <IconPicker />
      </div>
    </div>
  );
}

function Tile(props: {
  title: React.ReactNode;
  mode: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${classes.Tile} ${props.className ?? ''}`}>
      <header className={classes.TileHeader}>
        {props.title}
        <span className={classes.Mode}>{props.mode}</span>
      </header>
      {props.children}
    </section>
  );
}

/* Inbox: a master-detail list. A click selects one message, and modifier keys select more. */

interface Message {
  id: string;
  sender: string;
  subject: string;
  time: string;
  body: string;
}

const initialMessages: Message[] = [
  {
    id: 'm1',
    sender: 'Robin Chen',
    subject: 'Design review moved to Thursday',
    time: '09:42',
    body: 'The room was double-booked, so the review moves to Thursday at 2pm. The agenda stays the same.',
  },
  {
    id: 'm2',
    sender: 'Alex Morgan',
    subject: 'Release checklist',
    time: '09:17',
    body: 'Two items are still open on the checklist: the changelog and the migration guide. Can you take the guide?',
  },
  {
    id: 'm3',
    sender: 'Billing',
    subject: 'Your invoice for November',
    time: '08:03',
    body: 'Your invoice for November is ready. The payment will be collected on the 15th.',
  },
  {
    id: 'm4',
    sender: 'Morgan Reed',
    subject: 'Roadmap feedback',
    time: 'Yesterday',
    body: 'Thanks for the notes on the roadmap. I folded most of them into the second draft, see the doc.',
  },
  {
    id: 'm5',
    sender: 'Sam Taylor',
    subject: 'Flaky test on CI',
    time: 'Yesterday',
    body: 'The drag test failed again on WebKit. I think the pointer is not where the test expects it to be.',
  },
  {
    id: 'm6',
    sender: 'Riley Hayes',
    subject: 'Customer question about virtualized lists',
    time: 'Monday',
    body: 'A customer asks whether keyboard navigation reaches rows that are not rendered. Do we have a demo?',
  },
  {
    id: 'm7',
    sender: 'Casey Brown',
    subject: 'New icons',
    time: 'Monday',
    body: 'The new icon set is in the shared library. Let me know if any of them look off at 16 pixels.',
  },
  {
    id: 'm8',
    sender: 'Jordan Lee',
    subject: 'Lunch on Friday?',
    time: 'Sunday',
    body: 'A few of us are going to the new place on the corner on Friday. Want to join?',
  },
];

function Inbox() {
  const [messages, setMessages] = React.useState(initialMessages);
  const [selected, setSelected] = React.useState<string[]>(['m1']);

  const openMessage =
    selected.length === 1 ? messages.find((message) => message.id === selected[0]) : undefined;

  function archive() {
    setMessages((previous) => previous.filter((message) => !selected.includes(message.id)));
    setSelected([]);
  }

  let detail: React.ReactNode = <p className={classes.Empty}>No conversation selected</p>;
  if (openMessage) {
    detail = (
      <React.Fragment>
        <h3 className={classes.DetailSubject}>{openMessage.subject}</h3>
        <p className={classes.DetailMeta}>
          {openMessage.sender} · {openMessage.time}
        </p>
        <p className={classes.DetailBody}>{openMessage.body}</p>
      </React.Fragment>
    );
  } else if (selected.length > 1) {
    detail = <p className={classes.Empty}>{selected.length} conversations selected</p>;
  }

  return (
    <Listbox.Root multiple="opt-in" value={selected} onValueChange={setSelected}>
      <Tile
        className={classes.InboxTile}
        mode="opt-in multiple"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Inbox
          </Listbox.Label>
        }
      >
        <div className={classes.Inbox}>
          <Listbox.List className={`${classes.List} ${classes.MessageList}`}>
            {messages.map((message) => (
              <Listbox.Item
                key={message.id}
                value={message.id}
                label={message.subject}
                className={`${classes.Item} ${classes.Message}`}
              >
                <span className={classes.MessageSender}>{message.sender}</span>
                <span className={classes.MessageTime}>{message.time}</span>
                <span className={classes.MessageSubject}>{message.subject}</span>
              </Listbox.Item>
            ))}
          </Listbox.List>
          <div className={classes.Detail}>
            <div className={classes.DetailContent}>{detail}</div>
            <div className={classes.Toolbar}>
              <button
                type="button"
                className={classes.Button}
                disabled={selected.length === 0}
                onClick={archive}
              >
                Archive
              </button>
              <button
                type="button"
                className={classes.Button}
                disabled={messages.length === initialMessages.length}
                onClick={() => setMessages(initialMessages)}
              >
                Restore all
              </button>
            </div>
          </div>
        </div>
      </Tile>
    </Listbox.Root>
  );
}

/* Label filter: a facet of a search sidebar, with a field that narrows the options. */

const labels = [
  { name: 'accessibility', count: 42 },
  { name: 'bug', count: 128 },
  { name: 'breaking change', count: 7 },
  { name: 'docs', count: 63 },
  { name: 'enhancement', count: 91 },
  { name: 'good first issue', count: 15 },
  { name: 'performance', count: 23 },
  { name: 'regression', count: 9 },
  { name: 'test', count: 34 },
  { name: 'typescript', count: 27 },
];

function LabelFilter() {
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState<string[]>(['bug']);

  const visibleLabels = labels.filter((label) => label.name.includes(query.trim().toLowerCase()));

  return (
    <Listbox.Root multiple value={selected} onValueChange={setSelected}>
      <Tile
        className={classes.TallTile}
        mode="multiple"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Filter by label
          </Listbox.Label>
        }
      >
        <input
          aria-label="Search labels"
          placeholder="Search labels"
          className={classes.Input}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Listbox.List className={`${classes.List} ${classes.Fill}`}>
          {visibleLabels.map((label) => (
            <Listbox.Item
              key={label.name}
              value={label.name}
              label={label.name}
              className={`${classes.Item} ${classes.CheckItem}`}
            >
              <span className={classes.Checkbox}>
                <Listbox.ItemIndicator>
                  <CheckIcon />
                </Listbox.ItemIndicator>
              </span>
              <span>{label.name}</span>
              <span className={classes.Count}>{label.count}</span>
            </Listbox.Item>
          ))}
        </Listbox.List>
        <p className={classes.Footer}>
          {selected.length === 0 ? 'No labels selected' : selected.join(', ')}
        </p>
      </Tile>
    </Listbox.Root>
  );
}

/* Time slots: a single choice from grouped options, some of which are taken. */

const slotGroups = [
  {
    name: 'Morning',
    slots: [
      { time: '09:00', booked: false },
      { time: '09:30', booked: true },
      { time: '10:00', booked: false },
      { time: '10:30', booked: false },
      { time: '11:00', booked: true },
      { time: '11:30', booked: true },
    ],
  },
  {
    name: 'Afternoon',
    slots: [
      { time: '13:00', booked: false },
      { time: '13:30', booked: false },
      { time: '14:00', booked: true },
      { time: '14:30', booked: false },
      { time: '15:00', booked: false },
      { time: '15:30', booked: false },
    ],
  },
  {
    name: 'Evening',
    slots: [
      { time: '17:00', booked: true },
      { time: '17:30', booked: false },
      { time: '18:00', booked: false },
      { time: '18:30', booked: true },
    ],
  },
];

function TimeSlots() {
  const [slot, setSlot] = React.useState<string | null>(null);

  return (
    <Listbox.Root value={slot} onValueChange={setSlot}>
      <Tile
        className={classes.TallTile}
        mode="single, grouped"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Pick a time
          </Listbox.Label>
        }
      >
        <Listbox.List className={`${classes.List} ${classes.Fill}`}>
          {slotGroups.map((group) => (
            <Listbox.Group key={group.name}>
              <Listbox.GroupLabel className={classes.GroupLabel}>{group.name}</Listbox.GroupLabel>
              {group.slots.map((item) => (
                <Listbox.Item
                  key={item.time}
                  value={item.time}
                  disabled={item.booked}
                  className={classes.Item}
                >
                  <span>{item.time}</span>
                  {item.booked && <span className={classes.Count}>Booked</span>}
                </Listbox.Item>
              ))}
            </Listbox.Group>
          ))}
        </Listbox.List>
        <p className={classes.Footer}>{slot ? `Thursday at ${slot}` : 'No time selected'}</p>
      </Tile>
    </Listbox.Root>
  );
}

/* Column picker: a transfer list made of two listboxes. */

const allColumns = [
  'Name',
  'Email',
  'Role',
  'Team',
  'Location',
  'Status',
  'Last active',
  'Created',
  'Plan',
  'Seats',
];

function ColumnPicker() {
  const [shown, setShown] = React.useState(['Name', 'Email', 'Role']);
  const [selectedHidden, setSelectedHidden] = React.useState<string[]>([]);
  const [selectedShown, setSelectedShown] = React.useState<string[]>([]);

  const hidden = allColumns.filter((column) => !shown.includes(column));

  function show() {
    setShown((previous) => [...previous, ...selectedHidden]);
    setSelectedHidden([]);
  }

  function hide() {
    setShown((previous) => previous.filter((column) => !selectedShown.includes(column)));
    setSelectedShown([]);
  }

  function renderColumn(column: string) {
    return (
      <Listbox.Item key={column} value={column} className={classes.Item}>
        {column}
      </Listbox.Item>
    );
  }

  return (
    <Tile
      className={classes.WideTile}
      mode="multiple × 2"
      title={<h2 className={classes.TileTitle}>Table columns</h2>}
    >
      <div className={classes.Transfer}>
        <Listbox.Root multiple value={selectedHidden} onValueChange={setSelectedHidden}>
          <div className={classes.TransferSide}>
            <Listbox.Label className={classes.SmallLabel}>Hidden</Listbox.Label>
            <Listbox.List className={`${classes.List} ${classes.Framed}`}>
              {hidden.map(renderColumn)}
            </Listbox.List>
          </div>
        </Listbox.Root>
        <div className={classes.TransferButtons}>
          <button
            type="button"
            className={classes.Button}
            aria-label="Show the selected columns"
            disabled={selectedHidden.length === 0}
            onClick={show}
          >
            →
          </button>
          <button
            type="button"
            className={classes.Button}
            aria-label="Hide the selected columns"
            disabled={selectedShown.length === 0}
            onClick={hide}
          >
            ←
          </button>
        </div>
        <Listbox.Root multiple value={selectedShown} onValueChange={setSelectedShown}>
          <div className={classes.TransferSide}>
            <Listbox.Label className={classes.SmallLabel}>Shown</Listbox.Label>
            <Listbox.List className={`${classes.List} ${classes.Framed}`}>
              {shown.map(renderColumn)}
            </Listbox.List>
          </div>
        </Listbox.Root>
      </div>
    </Tile>
  );
}

/* Plan picker: a single choice between a few rich options. */

const plans = [
  { id: 'free', name: 'Free', price: '$0', description: 'One project, community support' },
  { id: 'team', name: 'Team', price: '$12', description: 'Unlimited projects, shared roles' },
  {
    id: 'business',
    name: 'Business',
    price: '$29',
    description: 'SSO, audit log, priority support',
  },
];

function PlanPicker() {
  return (
    <Listbox.Root defaultValue="team">
      <Tile
        mode="single"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Plan
          </Listbox.Label>
        }
      >
        <Listbox.List className={`${classes.List} ${classes.Plans}`}>
          {plans.map((plan) => (
            <Listbox.Item
              key={plan.id}
              value={plan.id}
              label={plan.name}
              className={`${classes.Item} ${classes.Plan}`}
            >
              <span className={classes.PlanName}>{plan.name}</span>
              <span className={classes.PlanPrice}>{plan.price}</span>
              <span className={classes.PlanDescription}>{plan.description}</span>
            </Listbox.Item>
          ))}
        </Listbox.List>
      </Tile>
    </Listbox.Root>
  );
}

/* Accent color: a horizontal listbox of swatches. */

const colors = [
  { name: 'Graphite', value: 'oklch(37.1% 0 0deg)' },
  { name: 'Red', value: 'oklch(57.7% 0.245 27.325deg)' },
  { name: 'Orange', value: 'oklch(70.5% 0.213 47.604deg)' },
  { name: 'Green', value: 'oklch(62.7% 0.194 149.214deg)' },
  { name: 'Blue', value: 'oklch(54.6% 0.245 262.881deg)' },
  { name: 'Violet', value: 'oklch(54.1% 0.281 293.009deg)' },
];

function AccentColor() {
  return (
    <Listbox.Root orientation="horizontal" defaultValue="Blue">
      <Tile
        className={classes.SmallTile}
        mode="single, horizontal"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Accent color
          </Listbox.Label>
        }
      >
        <Listbox.List className={`${classes.List} ${classes.Swatches}`}>
          {colors.map((item) => (
            <Listbox.Item
              key={item.name}
              value={item.name}
              aria-label={item.name}
              label={item.name}
              className={classes.Swatch}
              style={{ backgroundColor: item.value }}
            />
          ))}
        </Listbox.List>
      </Tile>
    </Listbox.Root>
  );
}

/* Reactions: a horizontal listbox where every option toggles on its own. */

const reactions = [
  { emoji: '👍', name: 'Thumbs up' },
  { emoji: '🎉', name: 'Party popper' },
  { emoji: '❤️', name: 'Heart' },
  { emoji: '🚀', name: 'Rocket' },
  { emoji: '👀', name: 'Eyes' },
];

function Reactions() {
  return (
    <Listbox.Root multiple orientation="horizontal" defaultValue={['Party popper']}>
      <Tile
        className={classes.SmallTile}
        mode="multiple, horizontal"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Reactions
          </Listbox.Label>
        }
      >
        <Listbox.List className={`${classes.List} ${classes.Swatches}`}>
          {reactions.map((reaction) => (
            <Listbox.Item
              key={reaction.name}
              value={reaction.name}
              aria-label={reaction.name}
              className={classes.Reaction}
            >
              {reaction.emoji}
            </Listbox.Item>
          ))}
        </Listbox.List>
      </Tile>
    </Listbox.Root>
  );
}

/* File browser: thousands of virtualized rows, where the selected ones can be deleted. */

interface FileEntry {
  id: number;
  name: string;
  kind: string;
  size: string;
}

const FILE_KINDS = [
  { prefix: 'IMG_', extension: 'jpg', kind: 'Image' },
  { prefix: 'report-', extension: 'pdf', kind: 'PDF' },
  { prefix: 'notes-', extension: 'md', kind: 'Markdown' },
  { prefix: 'clip-', extension: 'mov', kind: 'Video' },
  { prefix: 'export-', extension: 'csv', kind: 'Spreadsheet' },
];

const initialFiles: FileEntry[] = Array.from({ length: 2400 }, (_, index) => {
  const { prefix, extension, kind } = FILE_KINDS[(index * 7) % FILE_KINDS.length];
  return {
    id: index + 1,
    name: `${prefix}${String(index + 1).padStart(4, '0')}.${extension}`,
    kind,
    size: `${((index * 37) % 900) + 12} KB`,
  };
});

const FILE_ROW_SIZE = 32;
const countFormat = new Intl.NumberFormat('en-US');

function FileBrowser() {
  const [files, setFiles] = React.useState(initialFiles);
  const [selected, setSelected] = React.useState<number[]>([]);
  const [focusedRow, setFocusedRow] = React.useState(-1);
  const listRef = React.useRef<HTMLDivElement>(null);

  const items = React.useMemo(
    () =>
      Listbox.createItems(files, {
        getValue: (file) => file.id,
        getLabel: (file) => file.name,
      }),
    [files],
  );

  // Keep the focused item rendered, so it keeps focus when the list scrolls away from it.
  const rangeExtractor = React.useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (focusedRow === -1 || focusedRow >= range.count || indexes.includes(focusedRow)) {
        return indexes;
      }
      return [...indexes, focusedRow].sort((a, b) => a - b);
    },
    [focusedRow],
  );

  const virtualizer = useVirtualizer({
    count: files.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => FILE_ROW_SIZE,
    overscan: 5,
    rangeExtractor,
  });

  function deleteSelected() {
    const removed = new Set(selected);
    setFiles((previous) => previous.filter((file) => !removed.has(file.id)));
    setSelected([]);
  }

  return (
    <Listbox.Root
      items={items}
      multiple="opt-in"
      value={selected}
      onValueChange={setSelected}
      onItemHighlighted={(_, eventDetails) => {
        // An item that's already rendered scrolls into view on its own when it receives focus.
        const { index } = eventDetails;
        const isRendered = virtualizer.getVirtualItems().some((row) => row.index === index);
        if (index !== -1 && !isRendered) {
          virtualizer.scrollToIndex(index);
        }
      }}
    >
      <Tile
        className={classes.InboxTile}
        mode="opt-in multiple, virtualized"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Files
          </Listbox.Label>
        }
      >
        <Listbox.List
          ref={listRef}
          className={`${classes.List} ${classes.Fill}`}
          onKeyDown={(event) => {
            if ((event.key === 'Delete' || event.key === 'Backspace') && selected.length > 0) {
              deleteSelected();
            }
          }}
        >
          <div
            role="presentation"
            className={classes.VirtualContent}
            style={{ blockSize: virtualizer.getTotalSize() }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const file = files[virtualRow.index];
              return (
                <Listbox.Item
                  key={file.id}
                  value={file.id}
                  className={`${classes.Item} ${classes.VirtualRow}`}
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                  onFocus={() => setFocusedRow(virtualRow.index)}
                >
                  <span className={classes.FileName}>{file.name}</span>
                  <span className={classes.Count}>
                    {file.kind} · {file.size}
                  </span>
                </Listbox.Item>
              );
            })}
          </div>
        </Listbox.List>
        <div className={classes.StatusBar}>
          <span>
            {countFormat.format(selected.length)} of {countFormat.format(files.length)} selected
          </span>
          <button
            type="button"
            className={classes.Button}
            disabled={selected.length === 0}
            onClick={deleteSelected}
          >
            Delete
          </button>
        </div>
      </Tile>
    </Listbox.Root>
  );
}

/* Log stream: new lines arrive above the existing ones, which keep their selection. */

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

interface LogLine {
  id: number;
  level: LogLevel;
  text: string;
}

const logScript: [LogLevel, string][] = [
  ['INFO', 'Cycle started. 14 socks in, optimism nominal.'],
  ['DEBUG', 'Drum at 52 rpm. Socks sorted alphabetically by regret.'],
  ['INFO', 'Lint trap reports 3% sentience. Within tolerance.'],
  ['WARN', 'Left sock (argyle) has stopped responding to pings.'],
  ['ERROR', 'Sock count is 13. Expected 14. Recounting.'],
  ['ERROR', 'Sock count is 13.5. Recounting more carefully.'],
  ['DEBUG', 'Wormhole aperture is 0.4 socks wide and growing.'],
  ['WARN', 'Argyle sock detected in a neighbouring dimension. It seems happier there.'],
  ['INFO', 'Opened a support ticket with the laws of physics. Estimated reply: never.'],
  ['INFO', 'Fitted sheet has swallowed two pillowcases and a tea towel.'],
  ['WARN', 'Fitted sheet refuses to release hostages until folded correctly.'],
  ['ERROR', 'Nobody knows how to fold a fitted sheet. Negotiations stalled.'],
  ['DEBUG', 'Static charge at 9 kV. Sock and sweater are now legally married.'],
  ['INFO', 'Lint trap sentience at 11%. It has asked for a name.'],
  ['WARN', 'Lint trap has chosen the name "Gerald". Logging under protest.'],
  ['INFO', 'Gerald requests read access to the detergent drawer. Denied.'],
  ['ERROR', "UnpairedSockError: no matching 'left' for 'right'."],
  ['DEBUG', 'Retrying pair() with lower standards.'],
  ['INFO', 'Paired a navy sock with a black sock. Nobody will notice.'],
  ['WARN', 'Somebody noticed.'],
  ['INFO', 'Coin found in drum. Crediting 0.25 to the sock recovery fund.'],
  ['DEBUG', 'Tumble entropy at 98%. T-shirt is inside out and inside another T-shirt.'],
  ['WARN', 'Hoodie drawstring has fully retreated. Sending a safety pin.'],
  ['ERROR', 'Safety pin lost. Sending a second safety pin after the first.'],
  ['INFO', 'Wormhole returned an item: one sock, not ours, slightly warm.'],
  ['DEBUG', 'Foreign sock quarantined. It is a better sock than any we own.'],
  ['WARN', 'Gerald has unionized the dryer sheets.'],
  ['INFO', 'Dryer sheets demand "fewer cycles, more dignity".'],
  ['ERROR', 'Wool sweater exposed to high heat. It now fits a hamster.'],
  ['INFO', 'Hamster located. Sweater delivered. Customer satisfied.'],
  ['WARN', 'Cycle has 1 minute remaining. It has said this for 9 minutes.'],
  ['DEBUG', 'Buzzer armed. Volume: startling.'],
  ['INFO', 'Cycle complete. 13 socks out. Rounding up to 14 for the report.'],
  ['INFO', 'Next cycle scheduled. Gerald will supervise.'],
];

const LOG_LIMIT = 60;
const LOG_INTERVAL = 2500;

function createLogLine(id: number): LogLine {
  const [level, text] = logScript[id % logScript.length];
  return { id, level, text };
}

function formatLogTime(id: number) {
  // The first line is logged at 03:14:07, and each one after it 7 seconds later.
  const seconds = 3 * 3600 + 14 * 60 + 7 + id * 7;
  return [(seconds / 3600) % 24, (seconds / 60) % 60, seconds % 60]
    .map((part) => String(Math.floor(part)).padStart(2, '0'))
    .join(':');
}

const initialLog = Array.from({ length: 4 }, (_, index) => createLogLine(3 - index));

function LogStream() {
  const [lines, setLines] = React.useState(initialLog);
  const [selected, setSelected] = React.useState<number[]>([]);
  const [paused, setPaused] = React.useState(false);
  const interval = useInterval();

  // The newest line goes first, and the oldest ones are dropped from the end.
  const append = useStableCallback(() => {
    setLines((previous) => [createLogLine(previous[0].id + 1), ...previous].slice(0, LOG_LIMIT));
  });

  React.useEffect(() => {
    if (paused) {
      return undefined;
    }
    interval.start(LOG_INTERVAL, append);
    return interval.clear;
  }, [paused, interval, append]);

  let status = paused ? 'Paused' : 'Streaming';
  if (selected.length > 0) {
    status = `${selected.length} ${selected.length === 1 ? 'line' : 'lines'} selected`;
  }

  return (
    <Listbox.Root multiple="opt-in" value={selected} onValueChange={setSelected}>
      <Tile
        className={classes.TallTile}
        mode="opt-in, live"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Dryer 3 sock telemetry
          </Listbox.Label>
        }
      >
        <Listbox.List className={`${classes.List} ${classes.Fill}`}>
          {lines.map((line) => (
            <Listbox.Item
              key={line.id}
              value={line.id}
              label={line.text}
              className={`${classes.Item} ${classes.LogLine}`}
            >
              <span className={classes.LogMeta}>
                <span>{formatLogTime(line.id)}</span>
                <span className={classes.LogLevel} data-level={line.level}>
                  {line.level}
                </span>
              </span>
              <span>{line.text}</span>
            </Listbox.Item>
          ))}
        </Listbox.List>
        <div className={classes.StatusBar}>
          <span>{status}</span>
          <button
            type="button"
            className={classes.Button}
            onClick={() => setPaused((previous) => !previous)}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </Tile>
    </Listbox.Root>
  );
}

/* Icon picker: options that wrap into several rows. */

const icons = [
  { glyph: '★', name: 'Star' },
  { glyph: '♥', name: 'Heart' },
  { glyph: '♪', name: 'Note' },
  { glyph: '☀', name: 'Sun' },
  { glyph: '☾', name: 'Moon' },
  { glyph: '☁', name: 'Cloud' },
  { glyph: '☂', name: 'Umbrella' },
  { glyph: '⚑', name: 'Flag' },
  { glyph: '✉', name: 'Envelope' },
  { glyph: '✎', name: 'Pencil' },
  { glyph: '✂', name: 'Scissors' },
  { glyph: '⚙', name: 'Gear' },
  { glyph: '⚓', name: 'Anchor' },
  { glyph: '☎', name: 'Phone' },
  { glyph: '⌂', name: 'Home' },
  { glyph: '⌘', name: 'Command' },
  { glyph: '⏻', name: 'Power' },
  { glyph: '⚠', name: 'Warning' },
  { glyph: '✓', name: 'Check' },
  { glyph: '✕', name: 'Cross' },
  { glyph: '＋', name: 'Plus' },
  { glyph: '↻', name: 'Refresh' },
  { glyph: '⇧', name: 'Shift' },
  { glyph: '⌫', name: 'Backspace' },
  { glyph: '♻', name: 'Recycle' },
  { glyph: '♞', name: 'Knight' },
  { glyph: '♛', name: 'Queen' },
  { glyph: '⚐', name: 'Outline flag' },
  { glyph: '☆', name: 'Outline star' },
  { glyph: '♡', name: 'Outline heart' },
];

/**
 * Moves focus to the option above or below the focused one, which the listbox doesn't do
 * itself: it only knows the order of its options, not how they wrap into rows.
 */
function focusOptionInAdjacentRow(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
    return;
  }

  const current = (event.target as HTMLElement).closest<HTMLElement>('[role="option"]');
  if (!current) {
    return;
  }

  // Keep the list from scrolling.
  event.preventDefault();

  const direction = event.key === 'ArrowDown' ? 1 : -1;
  const currentRect = current.getBoundingClientRect();
  const currentCenter = currentRect.left + currentRect.width / 2;

  let closest: HTMLElement | null = null;
  let closestRowDistance = Infinity;
  let closestColumnDistance = Infinity;

  event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]').forEach((option) => {
    const rect = option.getBoundingClientRect();
    const rowDistance = (rect.top - currentRect.top) * direction;
    // Options in the same row start within a pixel of each other.
    if (rowDistance < 1 || rowDistance > closestRowDistance + 1) {
      return;
    }

    const columnDistance = Math.abs(rect.left + rect.width / 2 - currentCenter);
    if (rowDistance < closestRowDistance - 1 || columnDistance < closestColumnDistance) {
      closest = option;
      closestRowDistance = rowDistance;
      closestColumnDistance = columnDistance;
    }
  });

  (closest as HTMLElement | null)?.focus();
}

function IconPicker() {
  const [icon, setIcon] = React.useState<string | null>('Star');

  return (
    <Listbox.Root orientation="horizontal" value={icon} onValueChange={setIcon}>
      <Tile
        className={classes.TallTile}
        mode="single, wrapped"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Icon
          </Listbox.Label>
        }
      >
        <Listbox.List
          className={`${classes.List} ${classes.Fill} ${classes.IconGrid}`}
          onKeyDown={focusOptionInAdjacentRow}
        >
          {icons.map((item) => (
            <Listbox.Item
              key={item.name}
              value={item.name}
              label={item.name}
              aria-label={item.name}
              className={classes.Icon}
            >
              {item.glyph}
            </Listbox.Item>
          ))}
        </Listbox.List>
        <p className={classes.Footer}>{icon ?? 'No icon selected'}</p>
      </Tile>
    </Listbox.Root>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="m2.5 8.5 4 4 7-9" />
    </svg>
  );
}
