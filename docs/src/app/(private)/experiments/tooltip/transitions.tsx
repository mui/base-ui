'use client';
import * as React from 'react';
import { Tooltip } from '@base-ui/react/tooltip';
import { motion, AnimatePresence } from 'motion/react';
import { ExperimentHeader } from '../_components/ExperimentHeader';
import shared from '../popups/shared.module.css';
import styles from './transitions.module.css';

function TooltipPopup({ children, ...props }: React.ComponentProps<typeof Tooltip.Popup>) {
  return (
    <Tooltip.Popup {...props} className={`${shared.Popup} ${styles.TooltipPopup}`}>
      {children}
    </Tooltip.Popup>
  );
}

function AnchorButton({ children, ...props }: React.ComponentProps<typeof Tooltip.Trigger>) {
  return (
    <Tooltip.Trigger {...props} className={shared.Button}>
      {children}
    </Tooltip.Trigger>
  );
}

export default function TooltipTransitionExperiment() {
  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Tooltip transitions">
        Move between the grouped triggers, then try the standalone ones. Compare the transitions
        with and without <code>keepMounted</code>.
      </ExperimentHeader>
      <div className={styles.Examples}>
        <Examples keepMounted={false} />
        <Examples keepMounted />
        <section>
          <h2>
            CSS <code>@starting-style</code>
          </h2>
          <p>
            Kept for comparison. Support ended in{' '}
            <a href="https://github.com/mui/base-ui/pull/992">#992</a>.
          </p>
          <TooltipExample type="css-transition-starting-style">Starting style</TooltipExample>
        </section>
        <section>
          <h2>JavaScript animation</h2>
          <FramerMotion />
        </section>
      </div>
    </div>
  );
}

function Examples({ keepMounted }: { keepMounted: boolean }) {
  return (
    <section>
      <h2>keepMounted: {String(keepMounted)}</h2>
      <h3>CSS animations</h3>
      <div className={shared.Row}>
        <Tooltip.Provider closeDelay={200}>
          <TooltipExample
            type="css-animation"
            keepMounted={keepMounted}
            sideOffset={keepMounted ? 7 : (sizes) => sizes.anchor.height}
          >
            Animation A
          </TooltipExample>
          <TooltipExample type="css-animation" keepMounted={keepMounted}>
            Animation B
          </TooltipExample>
        </Tooltip.Provider>
      </div>
      <TooltipExample type="css-animation" keepMounted={keepMounted}>
        Single animation
      </TooltipExample>
      <h3>CSS transitions</h3>
      <div className={shared.Row}>
        <Tooltip.Provider closeDelay={200}>
          <TooltipExample type="css-transition" keepMounted={keepMounted}>
            Transition A
          </TooltipExample>
          <TooltipExample type="css-transition" keepMounted={keepMounted}>
            Transition B
          </TooltipExample>
        </Tooltip.Provider>
      </div>
      <TooltipExample type="css-transition" keepMounted={keepMounted}>
        Single transition
      </TooltipExample>
    </section>
  );
}

interface TooltipExampleProps {
  type: 'css-animation' | 'css-transition' | 'css-transition-starting-style';
  keepMounted?: boolean;
  sideOffset?: Tooltip.Positioner.Props['sideOffset'];
  children: string;
}

function TooltipExample({ children, type, keepMounted, sideOffset = 7 }: TooltipExampleProps) {
  return (
    <Tooltip.Root>
      <AnchorButton>{children}</AnchorButton>
      <Tooltip.Portal keepMounted={keepMounted}>
        <Tooltip.Positioner sideOffset={sideOffset}>
          <TooltipPopup data-type={type}>
            {typeof sideOffset === 'function' ? 'Offset matches trigger height' : 'Tooltip'}
          </TooltipPopup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function FramerMotion() {
  const [isOpen, setIsOpen] = React.useState(false);
  return (
    <Tooltip.Root open={isOpen} onOpenChange={setIsOpen}>
      <AnchorButton>Motion</AnchorButton>
      <AnimatePresence>
        {isOpen && (
          <Tooltip.Portal keepMounted>
            <Tooltip.Positioner sideOffset={7}>
              <TooltipPopup
                data-type="framer-motion"
                render={
                  <motion.div
                    animate={{ opacity: 1, scale: 1 }}
                    initial={{ opacity: 0, scale: 0.8 }}
                    exit={{ opacity: 0, scale: 0 }}
                  />
                }
              >
                Tooltip
              </TooltipPopup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        )}
      </AnimatePresence>
    </Tooltip.Root>
  );
}
