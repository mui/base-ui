import { Dialog } from '@base-ui/react/dialog';
import clsx from 'clsx';
import styles from '../../../(docs)/react/components/dialog/demos/hero/css-modules/index.module.css';
import dialogStyles from './dialog.module.css';
import mobileStyles from './mobile-scroll-lock.module.css';

export default function ExampleDialog() {
  return (
    <div className={mobileStyles.Page}>
      <Dialog.Root>
        <Dialog.Trigger className={styles.Button}>View notifications</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className={styles.Backdrop} />
          <Dialog.Popup className={clsx(styles.Popup, dialogStyles.Popup)}>
            <textarea
              placeholder="What's on your mind?"
              className={clsx(dialogStyles.Input, mobileStyles.Textarea)}
            />
            <div className={styles.Actions}>
              <Dialog.Close className={styles.Button}>Close</Dialog.Close>
            </div>
            <Dialog.Root>
              <Dialog.Trigger className={styles.Button}>View notifications</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Backdrop className={styles.Backdrop} />
                <Dialog.Popup className={clsx(styles.Popup, dialogStyles.Popup)}>
                  <textarea
                    placeholder="What's on your mind?"
                    className={clsx(dialogStyles.Input, mobileStyles.Textarea)}
                  />
                  <div className={styles.Actions}>
                    <Dialog.Close className={styles.Button}>Close</Dialog.Close>
                  </div>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
