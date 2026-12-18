'use client';
import * as React from 'react';
import { useScrollLock } from '@base-ui/utils/useScrollLock';
import { platform } from '@base-ui/utils/platform';
import styles from './basic.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ScrollLock() {
  const [enabled, setEnabled] = React.useState(false);
  const [bodyScrollY, setBodyScrollY] = React.useState(false);
  const [htmlScrollY, setHtmlScrollY] = React.useState(false);
  const [longContent, setLongContent] = React.useState(true);
  const [webkitScrollbars, setWebkitScrollbars] = React.useState(false);

  useScrollLock(enabled);

  React.useEffect(() => {
    document.body.style.overflowY = bodyScrollY ? 'scroll' : 'visible';
  }, [bodyScrollY]);

  React.useEffect(() => {
    document.documentElement.style.overflowY = htmlScrollY ? 'scroll' : '';
  }, [htmlScrollY]);

  React.useEffect(() => {
    if (platform.engine.webkit && webkitScrollbars) {
      // WORKAROUND:
      // WebKit has a bug where ::-webkit-scrollbar styles are not applied immediately
      const element = document.documentElement;
      const originalOverflow = element.style.overflow;
      element.style.overflow = 'hidden';
      element.getBoundingClientRect();
      element.style.overflow = originalOverflow;
    }
  }, [webkitScrollbars]);

  return (
    <div className={styles.Page}>
      {webkitScrollbars && (
        <style>
          {`
          ::-webkit-scrollbar {
            width: 0.75rem;
            height: 0.75rem;
          }
          ::-webkit-scrollbar-track {
            background: var(--color-active);
          }
          ::-webkit-scrollbar-thumb {
            background: var(--color-ink);
          }
          `}
        </style>
      )}

      <ExperimentHeader align="start" title="Scroll locking">
        On macOS, set <strong>Show scroll bars</strong> to <strong>Always</strong> in Appearance
        settings.
      </ExperimentHeader>
      <div className={styles.Marker}>
        <span>Fixed content should not shift</span>
      </div>
      <div className={styles.Controls}>
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Scroll lock
        </label>
        <label>
          <input
            type="checkbox"
            checked={bodyScrollY}
            onChange={(event) => setBodyScrollY(event.target.checked)}
          />
          <code>body overflow</code>
        </label>
        <label>
          <input
            type="checkbox"
            checked={htmlScrollY}
            onChange={(event) => setHtmlScrollY(event.target.checked)}
          />
          <code>html overflow</code>
        </label>
        <label>
          <input
            type="checkbox"
            checked={longContent}
            onChange={(event) => setLongContent(event.target.checked)}
          />
          Long content
        </label>
        <label>
          <input
            type="checkbox"
            checked={webkitScrollbars}
            onChange={(event) => setWebkitScrollbars(event.target.checked)}
          />
          WebKit scrollbars
        </label>
      </div>
      {[...Array(longContent ? 100 : 10)].map((_, i) => (
        <p key={i}>Scroll locking text content</p>
      ))}
    </div>
  );
}
