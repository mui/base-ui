'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import styles from './index.module.css';

interface LinkItemModel {
  id: string;
  label: string;
  href?: string;
  children?: LinkItemModel[];
}

const pages: LinkItemModel[] = [
  {
    id: 'overview',
    label: 'Overview',
    children: [
      {
        id: 'quick-start',
        label: 'Quick Start',
        href: 'https://base-ui.com/react/overview/quick-start',
      },
      {
        id: 'accessibility',
        label: 'Accessibility',
        href: 'https://base-ui.com/react/overview/accessibility',
      },
      { id: 'releases', label: 'Releases', href: 'https://base-ui.com/react/overview/releases' },
    ],
  },
  {
    id: 'handbook',
    label: 'Handbook',
    children: [
      { id: 'styling', label: 'Styling', href: 'https://base-ui.com/react/handbook/styling' },
      { id: 'animation', label: 'Animation', href: 'https://base-ui.com/react/handbook/animation' },
      {
        id: 'composition',
        label: 'Composition',
        href: 'https://base-ui.com/react/handbook/composition',
      },
    ],
  },
  { id: 'about', label: 'About', href: 'https://base-ui.com/react/overview/about' },
];

const items = Tree.createItems(pages, {
  getId: (page) => page.id,
  getLabel: (page) => page.label,
  getChildren: (page) => page.children,
  // @highlight-start
  // Pressing an item follows its link, so nothing can be selected.
  isSelectionDisabled: () => true,
  // @highlight-end
});

export default function ExampleTreeLinkItems() {
  return (
    <Tree.Root items={items} defaultExpandedItems={['overview']}>
      <Tree.List aria-label="Documentation" className={styles.Tree}>
        {(item: LinkItemModel) => {
          if (item.href) {
            return (
              // @highlight-start @focus @padding 1
              <Tree.LinkItem
                itemId={item.id}
                href={item.href}
                active={item.id === 'quick-start'}
                className={styles.LinkItem}
              >
                {/* @highlight-end */}
                <span className={styles.Label}>{item.label}</span>
              </Tree.LinkItem>
            );
          }

          return (
            <Tree.Item itemId={item.id} className={styles.Item}>
              <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                <ChevronIcon />
              </Tree.ItemExpansionTrigger>
              <span className={styles.Label}>{item.label}</span>
            </Tree.Item>
          );
        }}
      </Tree.List>
    </Tree.Root>
  );
}

function ChevronIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" {...props}>
      <path
        d="M4.5 2L8.5 6L4.5 10"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
