'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import styles from './index.module.css';

interface Member {
  id: string;
  fullName: string;
}

interface Team {
  name: string;
  members: Member[];
}

const teams: Team[] = [
  {
    name: 'Engineering',
    members: [
      { id: 'user-1', fullName: 'Alex Morgan' },
      { id: 'user-2', fullName: 'Sam Taylor' },
      { id: 'user-3', fullName: 'Jamie Wilson' },
    ],
  },
  {
    name: 'Design',
    members: [
      { id: 'user-4', fullName: 'Robin Chen' },
      { id: 'user-5', fullName: 'Casey Brown' },
      { id: 'user-6', fullName: 'Charlie Davis' },
    ],
  },
];

const groups = Listbox.createGroups(teams, {
  getChildren: (team) => team.members,
});

const items = Listbox.createItems(groups, {
  getValue: (member) => member.id,
  getLabel: (member) => member.fullName,
});

export default function ExampleListboxGrouped() {
  return (
    <Listbox.Root items={items} defaultValue="user-2">
      <div className={styles.Panel}>
        <div className={styles.Header}>
          <Listbox.Label className={styles.Label}>Assign to</Listbox.Label>
        </div>
        <Listbox.List className={styles.List}>
          {(team: Team) => (
            <Listbox.Group key={team.name} className={styles.Group}>
              <Listbox.GroupLabel className={styles.GroupLabel}>{team.name}</Listbox.GroupLabel>
              {team.members.map((member) => (
                <Listbox.Item key={member.id} value={member.id} className={styles.Item}>
                  <Listbox.ItemIndicator className={styles.ItemIndicator}>
                    <CheckIcon />
                  </Listbox.ItemIndicator>
                  <span className={styles.ItemText}>{member.fullName}</span>
                </Listbox.Item>
              ))}
            </Listbox.Group>
          )}
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="m2.5 8.5 4 4 7-9" />
    </svg>
  );
}
