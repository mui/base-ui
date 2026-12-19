'use client';
import * as React from 'react';
import { Autocomplete } from '@base-ui/react/autocomplete';
import { Combobox } from '@base-ui/react/combobox';
import { Field } from '@base-ui/react/field';
import { Select } from '@base-ui/react/select';
import selectStyles from '../select/long-list.module.css';
import comboboxStyles from '../combobox/combobox.module.css';
import formStyles from './form.module.css';
import styles from './autofill.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const states = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
const suburbs = ['Darlinghurst', 'Sydney', 'Surry Hills', 'Paddington', 'Redfern'];
const addressLines = [
  '4/59 Test Street',
  '21 King Street',
  '88 George Street',
  '12 Crown Street',
  '9 Oxford Street',
];

export default function Page() {
  const [stateValue, setStateValue] = React.useState<string | null>(null);
  const [suburbValue, setSuburbValue] = React.useState<string | null>(null);

  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Address autofill">
        This page mirrors an Australian address profile (Australia, NSW, Darlinghurst, 2000). Use
        Chrome&apos;s saved address profiles to autofill the hidden inputs used by Select and
        Combobox.
      </ExperimentHeader>

      <form autoComplete="on">
        <div className={styles.Section}>
          <div className={styles.SectionTitle}>Address profile fields</div>
          <div className={formStyles.Field}>
            <label className={formStyles.Label} htmlFor="country-name">
              Country/Region
            </label>
            <input
              id="country-name"
              name="country"
              autoComplete="country-name"
              className={formStyles.Input}
              placeholder="Australia"
            />
          </div>
          <div className={formStyles.Field}>
            <label className={formStyles.Label} htmlFor="organization">
              Organisation
            </label>
            <input
              id="organization"
              name="organization"
              autoComplete="organization"
              className={formStyles.Input}
              placeholder="Software"
            />
          </div>
          <div className={formStyles.Field}>
            <label className={formStyles.Label} htmlFor="full-name">
              Name
            </label>
            <input
              id="full-name"
              name="name"
              autoComplete="name"
              className={formStyles.Input}
              placeholder="Jane Doe"
            />
          </div>
          <div className={formStyles.Field}>
            <label className={formStyles.Label} htmlFor="street-address">
              Street address
            </label>
            <input
              id="street-address"
              name="street-address"
              autoComplete="street-address"
              className={formStyles.Input}
              placeholder="4/59 Test Street"
            />
          </div>
          <div className={styles.Row}>
            <div className={formStyles.Field}>
              <Autocomplete.Root items={addressLines} name="address-line1" openOnInputClick={false}>
                <div className={comboboxStyles.Field}>
                  <label htmlFor="address-line1-autocomplete">Address line 1 (Autocomplete)</label>
                  <div className={comboboxStyles.InputGroup}>
                    <Autocomplete.Input
                      id="address-line1-autocomplete"
                      className={comboboxStyles.Input}
                      placeholder="4/59 Test Street"
                      autoComplete="address-line1"
                    />
                    <div className={comboboxStyles.Actions}>
                      <Autocomplete.Trigger
                        className={comboboxStyles.ActionButton}
                        aria-label="Open address line list"
                      >
                        <ChevronDownIcon />
                      </Autocomplete.Trigger>
                    </div>
                  </div>
                </div>
                <Autocomplete.Portal>
                  <Autocomplete.Positioner className={comboboxStyles.Positioner} sideOffset={4}>
                    <Autocomplete.Popup className={comboboxStyles.Popup}>
                      <Autocomplete.Empty className={comboboxStyles.Empty}>
                        No addresses found.
                      </Autocomplete.Empty>
                      <Autocomplete.List className={comboboxStyles.List}>
                        {(addressLine: string) => (
                          <Autocomplete.Item
                            key={addressLine}
                            value={addressLine}
                            className={comboboxStyles.Item}
                          >
                            <span className={comboboxStyles.ItemIndicator} />
                            <div className={comboboxStyles.ItemText}>{addressLine}</div>
                          </Autocomplete.Item>
                        )}
                      </Autocomplete.List>
                    </Autocomplete.Popup>
                  </Autocomplete.Positioner>
                </Autocomplete.Portal>
              </Autocomplete.Root>
            </div>
            <div className={formStyles.Field}>
              <Combobox.Root
                items={suburbs}
                name="address-level2"
                autoComplete="address-level2"
                openOnInputClick={false}
                value={suburbValue}
                onValueChange={setSuburbValue}
              >
                <div className={comboboxStyles.Field}>
                  <label htmlFor="suburb-combobox">Suburb</label>
                  <div className={comboboxStyles.InputGroup}>
                    <Combobox.Input
                      id="suburb-combobox"
                      className={comboboxStyles.Input}
                      placeholder="Darlinghurst"
                      autoComplete="off"
                    />
                    <div className={comboboxStyles.Actions}>
                      <Combobox.Clear
                        className={comboboxStyles.ActionButton}
                        aria-label="Clear suburb"
                      >
                        <ClearIcon />
                      </Combobox.Clear>
                      <Combobox.Trigger
                        className={comboboxStyles.ActionButton}
                        aria-label="Open suburb list"
                      >
                        <ChevronDownIcon />
                      </Combobox.Trigger>
                    </div>
                  </div>
                </div>
                <Combobox.Portal>
                  <Combobox.Positioner className={comboboxStyles.Positioner} sideOffset={4}>
                    <Combobox.Popup className={comboboxStyles.Popup}>
                      <Combobox.Empty className={comboboxStyles.Empty}>
                        No suburbs found.
                      </Combobox.Empty>
                      <Combobox.List className={comboboxStyles.List}>
                        {(suburb: string) => (
                          <Combobox.Item
                            key={suburb}
                            value={suburb}
                            className={comboboxStyles.Item}
                          >
                            <Combobox.ItemIndicator className={comboboxStyles.ItemIndicator}>
                              <CheckIcon />
                            </Combobox.ItemIndicator>
                            <div className={comboboxStyles.ItemText}>{suburb}</div>
                          </Combobox.Item>
                        )}
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
            </div>
            <Field.Root className={formStyles.Field}>
              <Field.Label className={formStyles.Label} nativeLabel={false} render={<div />}>
                State
              </Field.Label>
              <Select.Root
                name="address-level1"
                autoComplete="address-level1"
                value={stateValue}
                onValueChange={setStateValue}
              >
                <Select.Trigger className={`${selectStyles.Select} ${styles.SelectTrigger}`}>
                  <Select.Value className={selectStyles.Value} placeholder="Select state" />
                  <Select.Icon className={selectStyles.SelectIcon}>
                    <ChevronUpDownIcon />
                  </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner className={selectStyles.Positioner} sideOffset={8}>
                    <Select.Popup className={selectStyles.Popup}>
                      <Select.ScrollUpArrow className={selectStyles.ScrollArrow} />
                      <Select.List className={selectStyles.List}>
                        {states.map((state) => (
                          <Select.Item key={state} value={state} className={selectStyles.Item}>
                            <Select.ItemIndicator className={selectStyles.ItemIndicator}>
                              <CheckIcon className={selectStyles.ItemIndicatorIcon} />
                            </Select.ItemIndicator>
                            <Select.ItemText className={selectStyles.ItemText}>
                              {state}
                            </Select.ItemText>
                          </Select.Item>
                        ))}
                      </Select.List>
                      <Select.ScrollDownArrow className={selectStyles.ScrollArrow} />
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </Field.Root>
            <div className={formStyles.Field}>
              <label className={formStyles.Label} htmlFor="postal-code">
                Postcode
              </label>
              <input
                id="postal-code"
                name="postal-code"
                autoComplete="postal-code"
                className={formStyles.Input}
                placeholder="2000"
              />
            </div>
          </div>
          <div className={styles.Row}>
            <div className={formStyles.Field}>
              <label className={formStyles.Label} htmlFor="phone">
                Phone
              </label>
              <input
                id="phone"
                name="tel"
                autoComplete="tel"
                className={formStyles.Input}
                placeholder="04199000199"
              />
            </div>
            <div className={formStyles.Field}>
              <label className={formStyles.Label} htmlFor="email">
                Email
              </label>
              <input
                id="email"
                name="email"
                autoComplete="email"
                className={formStyles.Input}
                placeholder="test@example.com"
              />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

function ChevronUpDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="8"
      height="12"
      viewBox="0 0 8 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      {...props}
    >
      <path d="M0.5 4.5L4 1.5L7.5 4.5" />
      <path d="M0.5 7.5L4 10.5L7.5 7.5" />
    </svg>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg fill="currentColor" width="10" height="10" viewBox="0 0 10 10" {...props}>
      <path d="M9.1603 1.12218C9.50684 1.34873 9.60427 1.81354 9.37792 2.16038L5.13603 8.66012C5.01614 8.8438 4.82192 8.96576 4.60451 8.99384C4.3871 9.02194 4.1683 8.95335 4.00574 8.80615L1.24664 6.30769C0.939709 6.02975 0.916013 5.55541 1.19372 5.24822C1.47142 4.94102 1.94536 4.91731 2.2523 5.19524L4.36085 7.10461L8.12299 1.33999C8.34934 0.993152 8.81376 0.895638 9.1603 1.12218Z" />
    </svg>
  );
}

function ClearIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

function ChevronDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
