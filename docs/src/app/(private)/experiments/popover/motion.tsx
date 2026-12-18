'use client';
import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import { motion, AnimatePresence } from 'motion/react';
import shared from '../popups/shared.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

function ConditionallyMounted() {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={shared.Button}>Trigger</Popover.Trigger>
      <AnimatePresence>
        {open && (
          <Popover.Portal keepMounted>
            <Popover.Positioner sideOffset={8}>
              <Popover.Popup
                className={shared.Popover}
                render={
                  <motion.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                  />
                }
              >
                Popup
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        )}
      </AnimatePresence>
    </Popover.Root>
  );
}

function AlwaysMounted() {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={shared.Button}>Trigger</Popover.Trigger>
      <Popover.Portal keepMounted>
        <Popover.Positioner sideOffset={8}>
          <Popover.Popup
            className={shared.Popover}
            render={
              <motion.div
                initial={false}
                animate={{
                  scale: open ? 1 : 0,
                  opacity: open ? 1 : 0,
                }}
              />
            }
          >
            Popup
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function NoOpacity() {
  const [open, setOpen] = React.useState(false);
  const actionsRef = React.useRef<Popover.Root.Actions>(null);

  return (
    <Popover.Root
      open={open}
      onOpenChange={(nextOpen, eventDetails) => {
        setOpen(nextOpen);
        eventDetails.preventUnmountOnClose();
      }}
      actionsRef={actionsRef}
    >
      <Popover.Trigger className={shared.Button}>Trigger</Popover.Trigger>
      <AnimatePresence>
        {open && (
          <Popover.Portal keepMounted>
            <Popover.Positioner sideOffset={8}>
              <Popover.Popup
                className={shared.Popover}
                render={
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    onAnimationComplete={() => {
                      if (!open) {
                        actionsRef.current?.unmount();
                      }
                    }}
                  />
                }
              >
                Popup
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        )}
      </AnimatePresence>
    </Popover.Root>
  );
}

export default function Page() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Popover mount and exit">
        Open and close each popover to compare the exit animations.
      </ExperimentHeader>
      <div className={shared.Stack}>
        <h2>Conditionally mounted</h2>
        <ConditionallyMounted />
        <h2>Always mounted</h2>
        <AlwaysMounted />
        <h2>No opacity</h2>
        <NoOpacity />
      </div>
    </React.Fragment>
  );
}
