import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';

export default function ScrollLock() {
  const [step, setStep] = React.useState(0);
  const style: React.CSSProperties = { position: 'fixed', top: 80, left: 80 };

  return (
    <div style={{ height: '300vh' }}>
      <button type="button" style={{ position: 'fixed' }} onClick={() => setStep(1)}>
        Start
      </button>
      <Dialog.Root open={step === 1}>
        <Dialog.Portal>
          <Dialog.Popup
            style={{ ...style, transition: 'opacity 300ms', opacity: step === 1 ? 1 : 0 }}
          >
            <Dialog.Title>First</Dialog.Title>
            <button type="button" onClick={() => setStep(2)}>
              Continue
            </button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root open={step === 2} onOpenChange={() => setStep(0)}>
        <Dialog.Portal>
          <Dialog.Popup style={style}>
            <Dialog.Title>Second</Dialog.Title>
            <Dialog.Close>Finish</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
