import * as React from 'react';
import { PreviewCard } from '@base-ui/react/preview-card';
import shared from '../popups/shared.module.css';
import styles from './nested.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function NestedPreviewCards() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Nested preview cards">
        Hover over the typography link, then hover over the link inside the preview to open a second
        card.
      </ExperimentHeader>
      <ExamplePreviewCard levels={2} />
    </React.Fragment>
  );
}

function ExamplePreviewCard({ levels }: { levels: number }) {
  return (
    <PreviewCard.Root>
      <div className={styles.Paragraph}>
        The principles of good{' '}
        <PreviewCard.Trigger
          className={shared.Link}
          href="https://en.wikipedia.org/wiki/Typography"
        >
          typography
        </PreviewCard.Trigger>{' '}
        remain into the digital age.
      </div>

      <PreviewCard.Portal>
        <PreviewCard.Positioner sideOffset={8} collisionAvoidance={{ side: 'none' }}>
          <PreviewCard.Popup className={`${shared.PreviewPopup} ${styles.Popup}`}>
            <PreviewCard.Arrow className={shared.Arrow} />
            <img
              width="448"
              height="300"
              className={styles.Image}
              src="https://images.unsplash.com/photo-1619615391095-dfa29e1672ef?q=80&w=448&h=300"
              alt="Station Hofplein signage in Rotterdam, Netherlands"
            />
            <div className={styles.Summary}>
              <strong>Typography</strong> is the art and science of arranging type to make written
              language clear, visually appealing, and effective in communication.
              {levels > 0 && <ExamplePreviewCard levels={levels - 1} />}
            </div>
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}
