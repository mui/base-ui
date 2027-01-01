'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import { Switch } from '@base-ui/react/switch';
import styles from '../../_index.module.css';
import controlStyles from './index.module.css';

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

export default function ExampleTreeControls() {
  const actionsRef = React.useRef<Tree.Root.Actions<Task>>(null);

  function updateTask(value: Tree.ItemValue, patch: Partial<Task>) {
    void actionsRef.current?.applyTransaction((transaction) => transaction.update(value, patch));
  }

  return (
    <div className={styles.Field}>
      {/* @focus-start */}
      <Tree.ActionProvider>
        <Tree.Root
          defaultItems={items}
          defaultExpandedValue={['website', 'mobile-app']}
          actionsRef={actionsRef}
        >
          <Tree.Label className={styles.Label}>Projects</Tree.Label>
          <Tree.List className={controlStyles.List}>
            {(task: Task) => (
              <Tree.Item
                value={task.value}
                className={controlStyles.Item}
                aria-description={
                  task.children ? undefined : 'Press Tab to reach the task controls'
                }
              >
                <Tree.Summary className={controlStyles.Summary}>
                  <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                    <ChevronIcon />
                  </Tree.ItemExpansionTrigger>
                  {task.children ? (
                    <span className={styles.ItemLabel}>{task.label}</span>
                  ) : (
                    <Tree.LinkAction
                      href="#"
                      onClick={(event) => event.preventDefault()}
                      className={controlStyles.Link}
                    >
                      {task.label}
                    </Tree.LinkAction>
                  )}
                </Tree.Summary>
                {/* A project has no controls, so its summary spans the row. */}
                {task.children ? null : (
                  <React.Fragment>
                    <Tree.Action className={controlStyles.Estimate}>
                      <input
                        value={task.estimate ?? ''}
                        onChange={(event) =>
                          updateTask(task.value, { estimate: event.target.value })
                        }
                        aria-label={`Estimate for ${task.label}, in hours`}
                        className={controlStyles.Input}
                      />
                      <span aria-hidden="true">h</span>
                    </Tree.Action>
                    <Tree.Action>
                      <label className={controlStyles.SwitchLabel}>
                        <Switch.Root
                          checked={task.done ?? false}
                          onCheckedChange={(done) => updateTask(task.value, { done })}
                          aria-label={`Mark ${task.label} as done`}
                          className={controlStyles.Switch}
                        >
                          <Switch.Thumb className={controlStyles.Thumb} />
                        </Switch.Root>
                        Done
                      </label>
                    </Tree.Action>
                    <Tree.Action>
                      <button
                        type="button"
                        aria-label={`Remove ${task.label}`}
                        className={controlStyles.RemoveButton}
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
