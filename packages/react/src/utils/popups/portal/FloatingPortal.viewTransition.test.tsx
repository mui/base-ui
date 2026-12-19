import * as React from 'react';
import { describe, expect, onTestFinished, test } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { FloatingPortal } from './FloatingPortal';
import { FloatingPortalLite } from './FloatingPortalLite';

describe.each([
  { name: 'FloatingPortal', Portal: FloatingPortal },
  { name: 'FloatingPortalLite', Portal: FloatingPortalLite },
])('$name container resolution', ({ Portal }) => {
  const { render: renderPortal } = createRenderer();

  test.each([
    { name: 'an ancestor ref', ancestor: true },
    { name: 'a later sibling ref', ancestor: false },
  ])(
    'mounts inside $name without waiting for a preparing view transition',
    async ({ ancestor }) => {
      // `ready` never settles, so a portal that waits for it never mounts.
      Object.defineProperty(document, 'activeViewTransition', {
        configurable: true,
        value: { ready: new Promise(() => {}) },
      });
      onTestFinished(() => {
        Reflect.deleteProperty(document, 'activeViewTransition');
      });

      function Test() {
        const container = React.useRef<HTMLDivElement>(null);
        const content = (
          <Portal container={container}>
            <div data-testid="content" />
          </Portal>
        );
        return ancestor ? (
          <div ref={container} data-testid="container">
            {content}
          </div>
        ) : (
          <React.Fragment>
            {content}
            <div ref={container} data-testid="container" />
          </React.Fragment>
        );
      }

      await renderPortal(<Test />, { strict: false });

      expect(screen.getByTestId('container')).toContainElement(screen.queryByTestId('content'));
    },
  );
});
