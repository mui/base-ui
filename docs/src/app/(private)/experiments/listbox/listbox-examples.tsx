'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import classes from './listbox-examples.module.css';

export default function ListboxExamplesExperiment() {
  return (
    <div className={classes.Page}>
      <h1 className={classes.PageTitle}>Listbox examples</h1>
      <div className={classes.Bento}>
        <Inbox />
        <LabelFilter />
        <TimeSlots />
        <ColumnPicker />
        <PlanPicker />
        <AccentColor />
        <Reactions />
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

/* Inbox: a master-detail list. The selection follows focus, and modifier keys select more. */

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

/* Time slots: a single choice from a visible list, where some options are taken. */

const slots = [
  { time: '09:00', booked: false },
  { time: '09:30', booked: true },
  { time: '10:00', booked: false },
  { time: '10:30', booked: false },
  { time: '11:00', booked: true },
  { time: '11:30', booked: true },
  { time: '13:00', booked: false },
  { time: '13:30', booked: false },
  { time: '14:00', booked: true },
  { time: '14:30', booked: false },
  { time: '15:00', booked: false },
  { time: '15:30', booked: false },
];

function TimeSlots() {
  const [slot, setSlot] = React.useState<string | null>(null);

  return (
    <Listbox.Root value={slot} onValueChange={setSlot}>
      <Tile
        className={classes.TallTile}
        mode="single"
        title={
          <Listbox.Label render={<h2 />} className={classes.TileTitle}>
            Pick a time
          </Listbox.Label>
        }
      >
        <Listbox.List className={`${classes.List} ${classes.Fill}`}>
          {slots.map((item) => (
            <Listbox.Item
              key={item.time}
              value={item.time}
              disabled={item.booked}
              className={`${classes.Item} ${classes.Slot}`}
            >
              <span>{item.time}</span>
              {item.booked && <span className={classes.Count}>Booked</span>}
            </Listbox.Item>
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
