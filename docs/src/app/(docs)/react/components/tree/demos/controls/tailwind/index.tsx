'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import { Switch } from '@base-ui/react/switch';

interface Task extends Tree.DefaultItem {
  estimate?: string;
  done?: boolean;
  children?: Task[];
}

const items: Task[] = [
  {
    value: 'website',
    label: 'Website redesign',
    children: [
      { value: 'wireframes', label: 'Wireframes', estimate: '4', done: true },
      { value: 'homepage-copy', label: 'Homepage copy', estimate: '2' },
    ],
  },
  {
    value: 'mobile-app',
    label: 'Mobile app',
    children: [{ value: 'login-screen', label: 'Login screen', estimate: '6' }],
  },
];

// The rows share the columns of the list, so their controls line up.
const ROW_CLASS =
  'col-span-full grid grid-cols-subgrid items-center gap-2 px-2 py-1 select-none text-sm/[1.5] text-neutral-950 ' +
  '[--leaf-offset:0rem] not-data-expandable:[--leaf-offset:1.75rem] ' +
  'hover:bg-neutral-100 ' +
  'data-selected:bg-neutral-200 focus-visible:outline-2 focus-visible:-outline-offset-1 ' +
  'focus-visible:outline-neutral-950 dark:text-white dark:hover:bg-neutral-800 ' +
  'dark:data-selected:bg-neutral-700 dark:focus-visible:outline-white ' +
  'border-s-2 border-transparent data-selected:border-neutral-950 dark:data-selected:border-white ' +
  'forced-colors:border-[color:Canvas] forced-colors:data-selected:border-[color:Highlight]';

const SUMMARY_CLASS =
  'ms-[calc(1.5rem*(var(--tree-item-level)-1))] flex min-w-0 flex-1 items-center gap-2 ' +
  'ps-[var(--leaf-offset)] data-spanning:col-span-full';

const ICON_BUTTON_CLASS =
  'relative after:absolute after:-inset-0.5 ' +
  'inline-flex size-5 shrink-0 items-center justify-center border-0 bg-transparent p-0 ' +
  'text-neutral-500 focus-visible:outline-2 focus-visible:outline-neutral-950 ' +
  'dark:text-neutral-400 dark:focus-visible:outline-white';

const LINK_CLASS =
  'min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-inherit underline ' +
  'decoration-neutral-500 underline-offset-2 hover:decoration-current ' +
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-950 ' +
  'dark:decoration-neutral-400 dark:focus-visible:outline-white';

const INPUT_CLASS =
  'box-border h-6 w-10 shrink-0 rounded-none border border-neutral-950 bg-transparent px-1.5 ' +
  'text-end font-[inherit] text-sm text-neutral-950 focus:outline-2 focus:-outline-offset-1 ' +
  'focus:outline-neutral-950 dark:border-white dark:text-white dark:focus:outline-white';

// The inset starts inside the 1px border, so 3px gives a 24px hit area.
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

export default function ExampleTreeControls() {
  const actionsRef = React.useRef<Tree.Root.Actions<Task>>(null);

  function updateTask(value: Tree.ItemValue, patch: Partial<Task>) {
    void actionsRef.current?.applyTransaction((transaction) => transaction.update(value, patch));
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {/* @focus-start */}
      <Tree.ActionProvider>
        <Tree.Root
          defaultItems={items}
          defaultExpandedValue={['website', 'mobile-app']}
          actionsRef={actionsRef}
        >
          <Tree.Label className="cursor-default text-sm font-bold text-neutral-950 dark:text-white">
            Projects
          </Tree.Label>
          <Tree.List className="box-border grid w-96 max-w-full grid-cols-[minmax(0,1fr)_repeat(3,auto)] border border-neutral-200 bg-white p-1 text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
            {(task: Task) => (
              <Tree.Item
                value={task.value}
                className={ROW_CLASS}
                aria-description={
                  task.children ? undefined : 'Press Tab to reach the task controls'
                }
              >
                <Tree.Summary className={SUMMARY_CLASS}>
                  <Tree.ItemExpansionTrigger
                    className={`${ICON_BUTTON_CLASS} data-expanded:[&_svg]:rotate-90 [&_svg]:size-3`}
                  >
                    <ChevronIcon />
                  </Tree.ItemExpansionTrigger>
                  {task.children ? (
                    <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                      {task.label}
                    </span>
                  ) : (
                    <Tree.LinkAction
                      href="#"
                      onClick={(event) => event.preventDefault()}
                      className={LINK_CLASS}
                    >
                      {task.label}
                    </Tree.LinkAction>
                  )}
                </Tree.Summary>
                {/* A project has no controls, so its summary spans the row. */}
                {task.children ? null : (
                  <React.Fragment>
                    <Tree.Action className="flex shrink-0 items-center gap-1">
                      <input
                        value={task.estimate ?? ''}
                        onChange={(event) =>
                          updateTask(task.value, { estimate: event.target.value })
                        }
                        aria-label={`Estimate for ${task.label}, in hours`}
                        className={INPUT_CLASS}
                      />
                      <span aria-hidden="true">h</span>
                    </Tree.Action>
                    <Tree.Action>
                      <label className="flex shrink-0 items-center gap-1.5">
                        <Switch.Root
                          checked={task.done ?? false}
                          onCheckedChange={(done) => updateTask(task.value, { done })}
                          aria-label={`Mark ${task.label} as done`}
                          className={SWITCH_CLASS}
                        >
                          <Switch.Thumb className={THUMB_CLASS} />
                        </Switch.Root>
                        Done
                      </label>
                    </Tree.Action>
                    <Tree.Action>
                      <button
                        type="button"
                        aria-label={`Remove ${task.label}`}
                        className={`${ICON_BUTTON_CLASS} hover:text-neutral-950 dark:hover:text-white [&_svg]:size-3.5`}
                        onClick={() =>
                          actionsRef.current?.applyTransaction((transaction) =>
                            transaction.remove(task.value),
                          )
                        }
                      >
                        <RemoveIcon />
                      </button>
                    </Tree.Action>
                  </React.Fragment>
                )}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>
      {/* @focus-end */}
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

function RemoveIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
