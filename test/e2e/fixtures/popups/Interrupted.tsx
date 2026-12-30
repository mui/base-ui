import { Dialog } from '@base-ui/react/dialog';

export default function Interrupted() {
  return (
    <div style={{ height: '300vh' }}>
      <style>
        {`.popup { transition: opacity 400ms; position: fixed; top: 120px; left: 120px; }
        .popup[data-starting-style], .popup[data-ending-style] { opacity: 0; }`}
      </style>
      <Dialog.Root>
        <Dialog.Trigger>Open</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup className="popup">
            <Dialog.Title>Settings</Dialog.Title>
            <input aria-label="Name" />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
