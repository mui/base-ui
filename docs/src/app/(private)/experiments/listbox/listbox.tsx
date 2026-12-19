'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import { ValueControls } from './_components/ValueControls';
import classes from './listbox.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

interface Member {
  id: string;
  fullName: string;
  disabled?: boolean;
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
      { id: 'user-3', fullName: 'Jamie Wilson', disabled: true },
      { id: 'user-4', fullName: 'Jordan Lee' },
      { id: 'user-5', fullName: 'Drew Bennett' },
      { id: 'user-6', fullName: 'Emery Clarke' },
      { id: 'user-7', fullName: 'Finley Ward' },
    ],
  },
  {
    name: 'Design',
    members: [
      { id: 'user-8', fullName: 'Robin Chen' },
      { id: 'user-9', fullName: 'Casey Brown' },
      { id: 'user-10', fullName: 'Charlie Davis', disabled: true },
      { id: 'user-11', fullName: 'Harper Quinn' },
      { id: 'user-12', fullName: 'Indigo Shaw' },
      { id: 'user-13', fullName: 'Jules Mercer' },
    ],
  },
  {
    name: 'Product',
    members: [
      { id: 'user-14', fullName: 'Morgan Reed' },
      { id: 'user-15', fullName: 'Taylor Brooks' },
      { id: 'user-16', fullName: 'Avery Stone', disabled: true },
      { id: 'user-17', fullName: 'Quinn Parker' },
      { id: 'user-18', fullName: 'Kai Hoffman' },
      { id: 'user-19', fullName: 'Lane Whitaker' },
    ],
  },
  {
    name: 'Support',
    members: [
      { id: 'user-20', fullName: 'Riley Hayes' },
      { id: 'user-21', fullName: 'Skyler Flynn' },
      { id: 'user-22', fullName: 'Dakota West', disabled: true },
      { id: 'user-23', fullName: 'Marlow Greene' },
      { id: 'user-24', fullName: 'Noel Fischer' },
      { id: 'user-25', fullName: 'Oakley Dunn' },
      { id: 'user-26', fullName: 'Peyton Marsh' },
    ],
  },
  {
    name: 'Marketing',
    members: [
      { id: 'user-27', fullName: 'Reese Calder' },
      { id: 'user-28', fullName: 'Sage Holloway' },
      { id: 'user-29', fullName: 'Tatum Ellis', disabled: true },
      { id: 'user-30', fullName: 'Val Okafor' },
      { id: 'user-31', fullName: 'Wren Castillo' },
      { id: 'user-32', fullName: 'Zion Abbott' },
    ],
  },
  {
    name: 'Sales',
    members: [
      { id: 'user-33', fullName: 'Arden Pike' },
      { id: 'user-34', fullName: 'Blake Sutton' },
      { id: 'user-35', fullName: 'Cameron Voss', disabled: true },
      { id: 'user-36', fullName: 'Devon Hale' },
      { id: 'user-37', fullName: 'Ellis Thorne' },
      { id: 'user-38', fullName: 'Frankie Lowe' },
    ],
  },
];

const members = teams.flatMap((team) => team.members);

const MULTIPLE = { single: false, multiple: true, 'opt-in': 'opt-in' } as const;

export default function ListboxExperiment() {
  const { settings } = useExperimentSettings<Settings>();

  // The value changes shape with the selection mode, so each mode starts empty.
  return <ControlledListbox key={settings.multiple} settings={settings} />;
}

function ControlledListbox({ settings }: { settings: Settings }) {
  const multiple = settings.multiple !== 'single';
  const [value, setValue] = React.useState<string | string[] | null>(multiple ? [] : null);

  function renderMember(member: Member) {
    return (
      <Listbox.Item
        key={member.id}
        value={member.id}
        disabled={member.disabled}
        className={classes.Item}
      >
        <Listbox.ItemIndicator className={classes.ItemIndicator}>
          <CheckIcon />
        </Listbox.ItemIndicator>
        <span className={classes.ItemText}>{member.fullName}</span>
      </Listbox.Item>
    );
  }

  return (
    <div className={classes.Root}>
      <ExperimentHeader align="start" title="Listbox">
        Change the selection mode in the sidebar and use the arrow keys to compare focus and
        selection.
      </ExperimentHeader>
      <Listbox.Root
        multiple={MULTIPLE[settings.multiple]}
        value={value}
        activateOnFocus={settings.activateOnFocus}
        orientation={settings.orientation}
        onValueChange={setValue}
      >
        <div className={classes.Panel}>
          <div className={classes.Header}>
            <Listbox.Label className={classes.Label}>Assign to</Listbox.Label>
          </div>
          <Listbox.List className={classes.List}>
            {settings.grouped
              ? teams.map((team) => (
                  <Listbox.Group key={team.name}>
                    <Listbox.GroupLabel className={classes.GroupLabel}>
                      {team.name}
                    </Listbox.GroupLabel>
                    {team.members.map(renderMember)}
                  </Listbox.Group>
                ))
              : members.map(renderMember)}
          </Listbox.List>
        </div>
      </Listbox.Root>
      <ValueControls
        multiple={multiple}
        defaultItemId="user-5"
        onSelectAll={() => setValue(members.map((member) => member.id))}
        onSelectNone={() => setValue(multiple ? [] : null)}
        onSelectItem={(itemId) => setValue(multiple ? [itemId] : itemId)}
      />
      <p className={classes.Value}>Value: {JSON.stringify(value)}</p>
    </div>
  );
}

interface Settings {
  activateOnFocus: boolean;
  orientation: 'vertical' | 'horizontal';
  multiple: keyof typeof MULTIPLE;
  grouped: boolean;
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  activateOnFocus: {
    type: 'boolean',
    label: 'Activate on focus',
    default: false,
  },
  orientation: {
    type: 'string',
    label: 'Orientation',
    options: ['vertical', 'horizontal'],
    default: 'vertical',
  },
  multiple: {
    type: 'string',
    label: 'Multiple',
    options: ['single', 'multiple', 'opt-in'],
    default: 'single',
  },
  grouped: {
    type: 'boolean',
    label: 'Grouped',
    default: true,
  },
};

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
