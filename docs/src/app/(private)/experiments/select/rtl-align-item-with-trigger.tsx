'use client';
import * as React from 'react';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Select } from '@base-ui/react/select';
import styles from './long-list.module.css';
import rtlStyles from './rtl-align-item-with-trigger.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const OPTIONS = [
  { value: 'arabic', label: 'العربية الفصحى' },
  { value: 'levantine', label: 'العربية الشامية' },
  { value: 'maghrebi', label: 'العربية المغاربية' },
  { value: 'sudanese', label: 'العربية السودانية' },
  { value: 'gulf', label: 'العربية الخليجية' },
];

export default function SelectRtlAlignItemWithTriggerExperiment() {
  const [open, setOpen] = React.useState(false);

  return (
    <DirectionProvider direction="rtl">
      <div dir="rtl" className={rtlStyles.Container}>
        <ExperimentHeader align="start" title="RTL select alignment">
          <span lang="ar">
            تجربة بسيطة لاختبار محاذاة <code>Select</code> في الاتجاه من اليمين إلى اليسار.
          </span>
        </ExperimentHeader>

        <div lang="ar" className={rtlStyles.Field}>
          <Select.Root defaultValue="arabic" open={open} onOpenChange={setOpen}>
            <Select.Label>اللهجة</Select.Label>
            <Select.Trigger className={styles.Select}>
              <Select.Value className={styles.Value}>
                {(value) => OPTIONS.find((option) => option.value === value)?.label ?? 'اختر لهجة'}
              </Select.Value>
              <Select.Icon className={styles.SelectIcon}>
                <ChevronUpDownIcon />
              </Select.Icon>
            </Select.Trigger>

            <Select.Portal>
              <Select.Positioner
                className={`${styles.Positioner} ${rtlStyles.Positioner}`}
                lang="ar"
                dir="rtl"
                sideOffset={8}
              >
                <Select.Popup className={styles.Popup} dir="rtl">
                  <Select.List className={styles.List}>
                    {OPTIONS.map(({ label, value }) => (
                      <Select.Item key={value} value={value} className={styles.Item}>
                        <Select.ItemIndicator className={styles.ItemIndicator}>
                          <CheckIcon className={styles.ItemIndicatorIcon} />
                        </Select.ItemIndicator>
                        <Select.ItemText className={styles.ItemText}>{label}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>
      </div>
    </DirectionProvider>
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
