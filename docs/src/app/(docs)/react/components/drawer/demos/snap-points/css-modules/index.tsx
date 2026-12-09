import { Drawer } from '@base-ui/react/drawer';
import styles from './index.module.css';

const snapPoints = ['30rem', 1];

export default function ExampleDrawerSnapPoints() {
  return (
    <Drawer.Root snapPoints={snapPoints}>
      <Drawer.Trigger className={styles.Button}>Open snap drawer</Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className={styles.Backdrop} />
        <Drawer.Viewport className={styles.Viewport}>
          <Drawer.Popup className={styles.Popup}>
            <div className={styles.DragArea}>
              <div className={styles.Handle} />
              <Drawer.Title className={styles.Title}>Snap points</Drawer.Title>
            </div>
            <Drawer.Content className={styles.Scroll}>
              <div className={styles.Content}>
                <div className={styles.Cards} aria-hidden>
                  {Array.from({ length: 20 }, (_, index) => (
                    <div className={styles.Card} key={index} />
                  ))}
                </div>
                <div className={styles.Actions}>
                  <Drawer.Close className={styles.Button}>Close</Drawer.Close>
                </div>
              </div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
