'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';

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

export default function ExampleListboxGrouped() {
  return (
    <Listbox.Root defaultValue="user-2">
      <div className="w-64 border border-neutral-950 bg-white text-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white has-[[role=listbox]:focus-visible]:outline-2 has-[[role=listbox]:focus-visible]:-outline-offset-1 has-[[role=listbox]:focus-visible]:outline-neutral-950 dark:has-[[role=listbox]:focus-visible]:outline-white">
        <div className="border-b border-neutral-200 px-3.5 py-3 dark:border-neutral-800">
          <Listbox.Label className="cursor-default text-sm font-bold">Assign to</Listbox.Label>
        </div>
        <Listbox.List className="max-h-80 overflow-y-auto outline-hidden">
          {teams.map((team) => (
            <Listbox.Group key={team.name} className="pb-2 last:pb-0">
              <Listbox.GroupLabel className="flex h-8 items-center border-b border-neutral-200 px-3.5 text-xs leading-4 font-bold tracking-wider uppercase select-none dark:border-neutral-800">
                {team.name}
              </Listbox.GroupLabel>
              {team.members.map((member) => (
                <Listbox.Item
                  key={member.id}
                  value={member.id}
                  className="grid cursor-default grid-cols-[1rem_1fr] items-center gap-3 px-3.5 py-1.5 text-sm outline-0 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white hover:bg-neutral-100 dark:hover:bg-neutral-800 data-highlighted:[&:not(:focus-visible,:hover)]:outline-1 data-highlighted:[&:not(:focus-visible,:hover)]:-outline-offset-1 data-highlighted:[&:not(:focus-visible,:hover)]:outline-neutral-400 data-disabled:text-neutral-500 dark:data-disabled:text-neutral-400"
                >
                  <Listbox.ItemIndicator className="col-start-1">
                    <CheckIcon />
                  </Listbox.ItemIndicator>
                  <span className="col-start-2">{member.fullName}</span>
                </Listbox.Item>
              ))}
            </Listbox.Group>
          ))}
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
