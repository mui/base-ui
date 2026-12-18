'use client';
import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import { Avatar } from '@base-ui/react/avatar';
import shared from '../popups/shared.module.css';
import { demoPopover } from './vertical-shared';
import styles from './vertical.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function MorphingToolbarDemo() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Vertical popover toolbar">
        Switch between Properties, History and Discussion to compare panel positions and sizes.
      </ExperimentHeader>
      <div className={`${shared.Toolbar} ${styles.Container}`}>
        <Popover.Trigger
          className={shared.IconButton}
          handle={demoPopover}
          payload={PropertiesPanel}
          id="properties-button"
        >
          <PropertiesIcon aria-label="Properties" className={styles.Icon} />
        </Popover.Trigger>

        <Popover.Trigger className={shared.IconButton} handle={demoPopover} payload={HistoryPanel}>
          <HistoryIcon aria-label="History" className={styles.Icon} />
        </Popover.Trigger>

        <Popover.Trigger
          className={shared.IconButton}
          handle={demoPopover}
          payload={DiscussionPanel}
        >
          <DiscussionIcon aria-label="Discussion" className={styles.Icon} />
        </Popover.Trigger>

        <Popover.Root handle={demoPopover}>
          {({ payload: Payload }) => (
            <Popover.Portal>
              <Popover.Positioner
                sideOffset={12}
                className={styles.Positioner}
                side="right"
                align="start"
              >
                <Popover.Popup className={`${shared.Popup} ${styles.Popup}`}>
                  <Popover.Arrow className={shared.Arrow} />

                  <Popover.Viewport className={`${shared.Viewport} ${styles.Viewport}`}>
                    {Payload !== undefined && <Payload />}
                  </Popover.Viewport>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          )}
        </Popover.Root>
      </div>
    </React.Fragment>
  );
}

function PropertiesPanel() {
  return (
    <div className={styles.PropertiesPanel}>
      <Popover.Title className={styles.Title}>Properties</Popover.Title>
      <div className={styles.Fields}>
        <div>
          <label className={styles.Label}>Title</label>
          <input className={shared.Input} defaultValue="React Conf 2025 talk outline" />
        </div>
        <div>
          <label className={styles.Label}>Visibility</label>
          <select className={shared.Input} defaultValue="Public">
            <option value="Public">Public</option>
            <option value="Private">Private</option>
          </select>
        </div>
      </div>
    </div>
  );
}

function HistoryPanel() {
  return (
    <div className={styles.HistoryPanel}>
      <Popover.Title className={styles.Title}>History</Popover.Title>
      <ol>
        <li>
          <Avatar.Root className={styles.Avatar}>
            <Avatar.Image
              src="https://images.unsplash.com/photo-1543610892-0b1f7e6d8ac1?w=128&h=128&dpr=2&q=80"
              width="48"
              height="48"
              className={styles.AvatarImage}
            />
          </Avatar.Root>
          <p>
            <span className={styles.UserName}>Jason Eventon</span> created this document{' '}
            <span className={styles.Time}>2 weeks ago</span>.
          </p>
        </li>
        <li>
          <Avatar.Root className={styles.Avatar}>
            <Avatar.Image
              src="https://images.unsplash.com/photo-1654110455429-cf322b40a906?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&w=128"
              width="48"
              height="48"
              className={styles.AvatarImage}
            />
          </Avatar.Root>
          <p>
            <span className={styles.UserName}>John Doe</span> approved{' '}
            <span className={styles.Time}>36m ago</span>.
          </p>
        </li>
      </ol>
    </div>
  );
}

function DiscussionPanel() {
  return (
    <div className={styles.DiscussionPanel}>
      <Popover.Title className={styles.Title}>Discussion</Popover.Title>
      <p className={styles.NoComments}>There aren't any comments yet.</p>
      <textarea className={`${shared.Input} ${styles.TextArea}`} placeholder="Write a comment…" />
      <div className={styles.Actions}>
        <button className={shared.Button} type="button">
          Post
        </button>
      </div>
    </div>
  );
}

function PropertiesIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="M12 11h4" />
      <path d="M12 16h4" />
      <path d="M8 11h.01" />
      <path d="M8 16h.01" />
    </svg>
  );
}

function HistoryIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l4 2" />
    </svg>
  );
}

function DiscussionIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
      <path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1" />
    </svg>
  );
}
