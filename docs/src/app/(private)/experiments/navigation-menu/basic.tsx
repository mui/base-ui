'use client';
import * as React from 'react';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { Collapsible } from '@base-ui/react/collapsible';
import menuStyles from '../menu/menu.module.css';
import styles from './navigation-menu.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ExampleNavigationMenu() {
  const [renderExtraItem, setRenderExtraItem] = React.useState(false);
  const [hoveredLink, setHoveredLink] = React.useState<string | null>(null);

  return (
    <React.Fragment>
      <ExperimentHeader title="Navigation menu">
        Move between menu items with the pointer or arrow keys and watch the panel resize.
      </ExperimentHeader>
      <div className={styles.Page}>
        <NavigationMenu.Root className={styles.Root}>
          <NavigationMenu.List className={styles.List}>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Overview
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <div className={styles.Overview}>
                  {/* Left side - Links */}
                  <div>
                    <ul className={styles.GridLinkList}>
                      {overviewLinks.map((item) => (
                        <li key={item.href}>
                          <Link
                            className={styles.LinkCard}
                            href={item.href}
                            onMouseEnter={() => {
                              setHoveredLink(item.href);
                            }}
                          >
                            <h3 className={styles.LinkTitle}>{item.title}</h3>
                            <p className={styles.LinkDescription}>{item.description}</p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Right side - Dynamic content */}
                  <div>
                    {hoveredLink && (
                      <div
                        className={styles.Preview}
                        style={{
                          width: hoveredLink === '/react/overview/quick-start' ? 200 : 400,
                          height: hoveredLink === '/react/overview/accessibility' ? 150 : 300,
                        }}
                      >
                        {hoveredLink === '/react/overview/quick-start' && (
                          <div>
                            <h4>Quick Start Guide</h4>
                            <p>
                              All components are included in a single package. Base UI is
                              tree-shakeable, so your app bundle will contain only the components
                              that you actually use.
                            </p>
                          </div>
                        )}
                        {hoveredLink === '/react/overview/accessibility' && (
                          <div>
                            <h4>Accessibility Features</h4>
                            <p>
                              ARIA attributes built-in, keyboard navigation, screen reader support,
                              and focus management.
                            </p>
                          </div>
                        )}
                        {hoveredLink === '/react/overview/releases' && (
                          <div>
                            <h4>Latest Releases</h4>
                            <p>
                              v1.0.0 - Major release with new components, performance improvements,
                              and bug fixes.
                            </p>
                          </div>
                        )}
                        {hoveredLink === '/react/overview/about' && (
                          <div>
                            <h4>About Base UI</h4>
                            <p>
                              Unstyled components that are fully customizable, and built by the MUI
                              team.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </NavigationMenu.Content>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Handbook
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <Collapsible.Root className={styles.CollapsibleRoot}>
                  <Collapsible.Trigger
                    className={`${menuStyles.Button} ${styles.CollapsibleTrigger}`}
                  >
                    Recovery keys
                  </Collapsible.Trigger>
                  <Collapsible.Panel className={styles.CollapsiblePanel}>
                    <div className={styles.RecoveryList}>
                      <div>alien-bean-pasta</div>
                      <div>wild-irish-burrito</div>
                      <div>horse-battery-staple</div>
                    </div>
                  </Collapsible.Panel>
                </Collapsible.Root>

                <button
                  className={menuStyles.Button}
                  type="button"
                  aria-pressed={renderExtraItem}
                  onClick={() => setRenderExtraItem(!renderExtraItem)}
                >
                  Render extra item
                </button>

                <ul className={styles.FlexLinkList}>
                  {handbookLinks.map((item) => (
                    <li key={item.href}>
                      <Link className={styles.LinkCard} href={item.href}>
                        <h3 className={styles.LinkTitle}>{item.title}</h3>
                        <p className={styles.LinkDescription}>{item.description}</p>
                      </Link>
                    </li>
                  ))}
                  {renderExtraItem && (
                    <li>
                      <Link className={styles.LinkCard} href="/react/overview/quick-start">
                        <h3 className={styles.LinkTitle}>Quick Start</h3>
                        <p className={styles.LinkDescription}>
                          Install and assemble your first component.
                        </p>
                      </Link>
                    </li>
                  )}
                </ul>
              </NavigationMenu.Content>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Product
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <MixedNestedNavigationMenuContent />
              </NavigationMenu.Content>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Long List
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <ul className={styles.LongList}>
                  {Array.from({ length: 50 }, (_, index) => (
                    <li key={index}>
                      <Link className={styles.LinkCard} href={`/item-${index}`}>
                        <h3 className={styles.LinkTitle}>Item {index + 1}</h3>
                        <p className={styles.LinkDescription}>
                          This is item number {index + 1} in the long list for testing scrollable
                          menus.
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </NavigationMenu.Content>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <Link className={menuStyles.BarTrigger} href="https://github.com/mui/base-ui">
                GitHub
              </Link>
            </NavigationMenu.Item>
          </NavigationMenu.List>

          <NavigationMenu.Portal>
            <NavigationMenu.Positioner
              align="start"
              className={styles.Positioner}
              sideOffset={10}
              alignOffset={-100}
              collisionPadding={{ top: 5, bottom: 5, left: 20, right: 20 }}
            >
              <NavigationMenu.Popup className={`${menuStyles.Surface} ${styles.Popup}`}>
                <NavigationMenu.Arrow className={`${menuStyles.Arrow} ${styles.Arrow}`} />
                <NavigationMenu.Viewport className={styles.Viewport} />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>

        <NavigationMenu.Root className={styles.Root}>
          <NavigationMenu.List className={styles.List}>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Overview
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <table role="presentation">
                  <tbody>
                    <tr>
                      <td>
                        <ul className={styles.GridLinkList}>
                          {overviewLinks.map((item) => (
                            <li key={item.href}>
                              <Link className={styles.LinkCard} href={item.href}>
                                <h3 className={styles.LinkTitle}>{item.title}</h3>
                                <p className={styles.LinkDescription}>{item.description}</p>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td>
                        <ul className={styles.FlexLinkList}>
                          <li>
                            <Link className={styles.LinkCard} href="/react/components">
                              <h3 className={styles.LinkTitle}>Components</h3>
                              <p className={styles.LinkDescription}>
                                Browse primitives for building product UI.
                              </p>
                            </Link>
                          </li>
                          <li>
                            <Link className={styles.LinkCard} href="/react/hooks">
                              <h3 className={styles.LinkTitle}>Hooks</h3>
                              <p className={styles.LinkDescription}>
                                Use shared behavior without adopting styles.
                              </p>
                            </Link>
                          </li>
                        </ul>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </NavigationMenu.Content>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <Link className={menuStyles.BarTrigger} href="https://github.com/mui/base-ui">
                GitHub
              </Link>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Handbook
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <ul className={styles.FlexLinkList}>
                  {handbookLinks.map((item) => (
                    <li key={item.href}>
                      <Link className={styles.LinkCard} href={item.href}>
                        <h3 className={styles.LinkTitle}>{item.title}</h3>
                        <p className={styles.LinkDescription}>{item.description}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>

          <NavigationMenu.Portal>
            <NavigationMenu.Positioner
              className={styles.Positioner}
              sideOffset={10}
              collisionPadding={{ top: 5, bottom: 5, left: 20, right: 20 }}
              style={{
                ['--duration' as string]: '1.25s',
                ['--easing' as string]: 'linear',
              }}
            >
              <NavigationMenu.Popup className={`${menuStyles.Surface} ${styles.Popup}`}>
                <NavigationMenu.Arrow className={`${menuStyles.Arrow} ${styles.Arrow}`} />
                <NavigationMenu.Viewport className={styles.Viewport} />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>

        <NavigationMenu.Root className={`${styles.Root} ${styles.BottomRoot}`}>
          <NavigationMenu.List className={styles.List}>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Overview
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <ul className={styles.GridLinkList}>
                  {overviewLinks.map((item) => (
                    <li key={item.href}>
                      <Link className={styles.LinkCard} href={item.href}>
                        <h3 className={styles.LinkTitle}>{item.title}</h3>
                        <p className={styles.LinkDescription}>{item.description}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </NavigationMenu.Content>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
                Handbook
                <NavigationMenu.Icon className={styles.Icon}>
                  <ChevronDownIcon />
                </NavigationMenu.Icon>
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className={styles.Content}>
                <button
                  className={menuStyles.Button}
                  type="button"
                  aria-pressed={renderExtraItem}
                  onClick={() => setRenderExtraItem(!renderExtraItem)}
                >
                  Render extra item
                </button>

                <ul className={styles.FlexLinkList}>
                  {handbookLinks.map((item) => (
                    <li key={item.href}>
                      <Link className={styles.LinkCard} href={item.href}>
                        <h3 className={styles.LinkTitle}>{item.title}</h3>
                        <p className={styles.LinkDescription}>{item.description}</p>
                      </Link>
                    </li>
                  ))}
                  {renderExtraItem && (
                    <li>
                      <Link className={styles.LinkCard} href="/react/overview/quick-start">
                        <h3 className={styles.LinkTitle}>Quick Start</h3>
                        <p className={styles.LinkDescription}>
                          Install and assemble your first component.
                        </p>
                      </Link>
                    </li>
                  )}
                </ul>
              </NavigationMenu.Content>
            </NavigationMenu.Item>

            <NavigationMenu.Item>
              <Link className={menuStyles.BarTrigger} href="https://github.com/mui/base-ui">
                GitHub
              </Link>
            </NavigationMenu.Item>
          </NavigationMenu.List>

          <NavigationMenu.Portal>
            <NavigationMenu.Positioner
              className={styles.Positioner}
              sideOffset={10}
              collisionPadding={{ top: 5, bottom: 5, left: 20, right: 20 }}
            >
              <NavigationMenu.Popup className={`${menuStyles.Surface} ${styles.Popup}`}>
                <NavigationMenu.Arrow className={`${menuStyles.Arrow} ${styles.Arrow}`} />
                <NavigationMenu.Viewport className={styles.Viewport} />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </div>
    </React.Fragment>
  );
}

function MixedNestedNavigationMenuContent() {
  return (
    <NavigationMenu.Root orientation="vertical" defaultValue="developers">
      <div className={styles.InlineNestedShell}>
        <NavigationMenu.List className={styles.InlineNestedList}>
          <NavigationMenu.Item value="developers">
            <NavigationMenu.Trigger className={styles.InlineNestedTrigger}>
              <span>Developers</span>
              <span className={styles.InlineNestedHint}>Go from idea to UI faster.</span>
            </NavigationMenu.Trigger>
            <NavigationMenu.Content className={styles.InlineNestedContent}>
              <div className={styles.SubmenuStack}>
                <div>
                  <h3 className={styles.SectionTitle}>
                    Build product UI without giving up control
                  </h3>
                  <p className={styles.SectionDescription}>
                    Hover Composition and move into the popup across the gap to test the handoff.
                  </p>
                </div>

                <ul className={styles.FlexLinkList}>
                  <li>
                    <Link className={styles.LinkCard} href="/react/overview/quick-start">
                      <h3 className={styles.LinkTitle}>Quick start</h3>
                      <p className={styles.LinkDescription}>
                        Install Base UI and get your first interactive primitive on screen fast.
                      </p>
                    </Link>
                  </li>
                  <li>
                    <Link className={styles.LinkCard} href="/react/overview/accessibility">
                      <h3 className={styles.LinkTitle}>Accessibility</h3>
                      <p className={styles.LinkDescription}>
                        Review keyboard support and semantic defaults before anything ships.
                      </p>
                    </Link>
                  </li>
                  <li>
                    <NavigationMenu.Root>
                      <NavigationMenu.List>
                        <NavigationMenu.Item value="composition">
                          <NavigationMenu.Trigger
                            className={`${menuStyles.Button} ${styles.DeepSubmenuTrigger}`}
                          >
                            Composition
                            <span aria-hidden>→</span>
                          </NavigationMenu.Trigger>
                          <NavigationMenu.Content className={styles.DeepSubmenuContent}>
                            <div className={styles.SubmenuStack}>
                              <div>
                                <h4 className={styles.SectionTitle}>Composition popup</h4>
                                <p className={styles.SectionDescription}>
                                  This positioned submenu reproduces the inline-to-popup cursor path
                                  from the bug report.
                                </p>
                              </div>
                              <ul className={styles.FlexLinkList}>
                                {deepLinks.map((item) => (
                                  <li key={item.href}>
                                    <Link className={styles.LinkCard} href={item.href}>
                                      <h3 className={styles.LinkTitle}>{item.title}</h3>
                                      <p className={styles.LinkDescription}>{item.description}</p>
                                    </Link>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </NavigationMenu.Content>
                        </NavigationMenu.Item>
                      </NavigationMenu.List>

                      <NavigationMenu.Portal>
                        <NavigationMenu.Positioner
                          className={styles.Positioner}
                          side="right"
                          sideOffset={10}
                          collisionPadding={{
                            top: 5,
                            bottom: 5,
                            left: 20,
                            right: 20,
                          }}
                        >
                          <NavigationMenu.Popup className={`${menuStyles.Surface} ${styles.Popup}`}>
                            <NavigationMenu.Viewport className={styles.Viewport} />
                          </NavigationMenu.Popup>
                        </NavigationMenu.Positioner>
                      </NavigationMenu.Portal>
                    </NavigationMenu.Root>
                  </li>
                </ul>
              </div>
            </NavigationMenu.Content>
          </NavigationMenu.Item>

          <NavigationMenu.Item value="systems">
            <NavigationMenu.Trigger className={styles.InlineNestedTrigger}>
              <span>Design systems</span>
              <span className={styles.InlineNestedHint}>
                Move here to close the current branch.
              </span>
            </NavigationMenu.Trigger>
            <NavigationMenu.Content className={styles.InlineNestedContent}>
              <div className={styles.SubmenuStack}>
                <h3 className={styles.SectionTitle}>
                  Turn shared standards into working components
                </h3>
                <p className={styles.SectionDescription}>
                  A sibling panel for quickly switching the active inline branch while you test
                  hover transitions.
                </p>
              </div>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>

        <NavigationMenu.Viewport className={styles.InlineNestedViewport} />
      </div>
    </NavigationMenu.Root>
  );
}

function Link(props: NavigationMenu.Link.Props) {
  return (
    <NavigationMenu.Link
      render={
        // Use the `render` prop to render your framework's Link component
        // for client-side routing.
        // e.g. `<NextLink href={props.href} />` instead of `<a />`.
        <a />
      }
      {...props}
    />
  );
}

function ChevronDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" {...props}>
      <path d="M1 3.5L5 7.5L9 3.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

const overviewLinks = [
  {
    href: '/react/overview/quick-start',
    title: 'Quick Start',
    description: 'Install and assemble your first component.',
  },
  {
    href: '/react/overview/accessibility',
    title: 'Accessibility',
    description: 'Learn how we build accessible components.',
  },
  {
    href: '/react/overview/releases',
    title: 'Releases',
    description: 'See what’s new in the latest Base UI versions.',
  },
  {
    href: '/react/overview/about',
    title: 'About',
    description: 'Learn more about Base UI and our mission.',
  },
] as const;

const handbookLinks = [
  {
    href: '/react/handbook/styling',
    title: 'Styling',
    description:
      'Base UI components can be styled with plain CSS, Tailwind CSS, CSS-in-JS, or CSS Modules.',
  },
  {
    href: '/react/handbook/animation',
    title: 'Animation',
    description:
      'Base UI components can be animated with CSS transitions, CSS animations, or JavaScript libraries.',
  },
  {
    href: '/react/handbook/composition',
    title: 'Composition',
    description:
      'Base UI components can be replaced and composed with your own existing components.',
  },
] as const;

const deepLinks = [
  {
    href: '/react/handbook/composition',
    title: 'Composition handbook',
    description: 'Follow the hover path into this popup and confirm the entire chain stays open.',
  },
  {
    href: '/react/components/navigation-menu',
    title: 'Navigation Menu docs',
    description: 'Compare the experiment against the shipped component guidance and examples.',
  },
] as const;
