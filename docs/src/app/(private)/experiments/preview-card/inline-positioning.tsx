'use client';
import * as React from 'react';
import { PreviewCard } from '@base-ui/react/preview-card';
import { useExperimentSettings } from '../_components/SettingsPanel';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import shared from '../popups/shared.module.css';
import styles from './inline-positioning.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

interface Settings {
  use300msDelay: boolean;
}

const DELAY_MS = 300;

function getDelay(settings: Settings) {
  return settings.use300msDelay ? DELAY_MS : 0;
}

const previewCards = {
  classicalProportion: {
    href: 'https://en.wikipedia.org/wiki/Proportion_(architecture)',
    title: 'Classical proportion',
    summary:
      'A compact reference for ratios, page blocks, and the calm geometry that still shapes editorial layouts.',
    artwork: 'linear-gradient(135deg, #efe5d3 0%, #d9c7a5 48%, #b88b4a 100%)',
  },
  opticalSizing: {
    href: 'https://en.wikipedia.org/wiki/Optical_size',
    title: 'Optical sizing',
    summary:
      'Type tuned for its rendered size keeps counters open, joins sturdy, and rhythm readable at small scales.',
    artwork: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 48%, #60a5fa 100%)',
  },
  newspaperSystems: {
    href: 'https://en.wikipedia.org/wiki/Newspaper_design',
    title: 'Newspaper systems',
    summary:
      'Narrow columns and tightly controlled measures make wrapped inline anchors especially easy to inspect.',
    artwork: 'linear-gradient(135deg, #e5e7eb 0%, #d1d5db 52%, #9ca3af 100%)',
  },
  marginAlignment: {
    href: 'https://en.wikipedia.org/wiki/Hanging_punctuation',
    title: 'Optical margin alignment',
    summary:
      'Hanging punctuation keeps the text edge visually straight even when commas and quotes sit outside the block.',
    artwork: 'linear-gradient(135deg, #fce7f3 0%, #fbcfe8 52%, #f472b6 100%)',
  },
  captionRhythm: {
    href: 'https://en.wikipedia.org/wiki/Grid_(graphic_design)',
    title: 'Caption rhythm',
    summary:
      'Captions and asides often contain the longest inline references in a layout, which makes them a useful wrap case.',
    artwork: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 48%, #4ade80 100%)',
  },
  joinedFragments: {
    href: 'https://en.wikipedia.org/wiki/Line_wrap_and_word_wrap',
    title: 'Joined fragments',
    summary:
      'Two neighboring inline references should still track the hovered line even when they meet at punctuation.',
    artwork: 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 48%, #8b5cf6 100%)',
  },
  pairedReferences: {
    href: 'https://en.wikipedia.org/wiki/Microtypography',
    title: 'Paired references',
    summary:
      'This case helps inspect how a second link behaves when it starts exactly where another wrapped trigger ends.',
    artwork: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 52%, #f59e0b 100%)',
  },
} as const;

export default function InlinePositioningExperiment() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Inline preview cards">
        Hover over different lines of the same link to check where the preview appears.
      </ExperimentHeader>
      <div className={styles.Experiment}>
        <section className={styles.Section}>
          <p className={styles.SectionLabel}>Preview Cards</p>
          <p className={styles.Paragraph}>
            Editors still bounce between{' '}
            <PreviewCardLink {...previewCards.classicalProportion}>
              classical proportion
            </PreviewCardLink>
            , <PreviewCardLink {...previewCards.opticalSizing}>optical sizing</PreviewCardLink>, and{' '}
            <PreviewCardLink {...previewCards.newspaperSystems}>
              newspaper systems that deliberately wrap across several carefully measured lines
            </PreviewCardLink>
            . They also compare{' '}
            <PreviewCardLink {...previewCards.marginAlignment}>
              optical margin alignment
            </PreviewCardLink>{' '}
            with{' '}
            <PreviewCardLink {...previewCards.captionRhythm}>
              caption rhythms that keep long annotations moving into the next line
            </PreviewCardLink>
            , while slash-joined references like{' '}
            <PreviewCardLink {...previewCards.joinedFragments}>
              joined inline fragments that want to wrap awkwardly
            </PreviewCardLink>
            /
            <PreviewCardLink {...previewCards.pairedReferences}>
              paired references that continue immediately after the slash
            </PreviewCardLink>{' '}
            make it easier to inspect conjoining inline cases.
          </p>
        </section>
      </div>
    </React.Fragment>
  );
}

interface PreviewCardLinkProps {
  href: string;
  title: string;
  summary: string;
  artwork: string;
  children: React.ReactNode;
}

function PreviewCardLink(props: PreviewCardLinkProps) {
  const { settings } = useExperimentSettings<Settings>();
  const { href, title, summary, artwork, children } = props;
  const delay = getDelay(settings);

  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger className={shared.Link} closeDelay={delay} delay={delay} href={href}>
        {children}
      </PreviewCard.Trigger>
      <PreviewCard.Portal>
        <PreviewCard.Positioner sideOffset={8}>
          <PreviewCard.Popup className={`${shared.PreviewPopup} ${styles.PreviewPopup}`}>
            <PreviewCard.Arrow className={shared.Arrow} />
            <div className={styles.Artwork} style={{ background: artwork }}>
              <span className={styles.ArtworkLabel}>{title}</span>
            </div>
            <div className={styles.CardBody}>
              <p className={styles.CardTitle}>{title}</p>
              <p className={styles.Summary}>{summary}</p>
            </div>
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  use300msDelay: {
    type: 'boolean',
    label: 'Use 300ms delay',
    default: false,
  },
};
