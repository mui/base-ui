'use client';
import { Toast } from '@base-ui/react/toast';
import demoStyles from '../../../(docs)/react/components/toast/demos/position/css-modules/index.module.css';
import styles from './basic.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const globalToastManager = Toast.createToastManager();

function showGlobalToast() {
  globalToastManager.promise(fetchUserData(), {
    error: 'Failed to fetch user data',
    success: 'User data loaded!',
    loading: 'Fetching user data…',
  });
}

function fetchUserData() {
  return new Promise((resolve, reject) => {
    // Simulate API call with a 50% chance of success
    setTimeout(() => {
      const success = Math.random() > 0.5;
      if (success) {
        resolve({ name: 'John Doe', email: 'john@example.com' });
      } else {
        reject(new Error('Failed to fetch user data'));
      }
    }, 1000);
  });
}

export default function Page() {
  return (
    <Toast.Provider toastManager={globalToastManager}>
      <ExperimentHeader title="Toast notifications">
        Trigger several notifications in succession, then dismiss one from the stack.
      </ExperimentHeader>
      <Toast.Viewport className={demoStyles.Viewport}>
        <Toasts />
      </Toast.Viewport>
      <ToastButtons />
    </Toast.Provider>
  );
}

function ToastButtons() {
  const toastManager = Toast.useToastManager();

  function showRegularToast() {
    toastManager.add({
      title: 'Toast created',
      description: 'This is a toast.',
    });
  }

  function showActionToast() {
    toastManager.add({
      type: 'undo',
      title: 'Message deleted',
    });
  }

  return (
    <div className={styles.Actions}>
      <button className={demoStyles.Button} type="button" onClick={showRegularToast}>
        Show regular toast
      </button>
      <button className={demoStyles.Button} type="button" onClick={showActionToast}>
        Show action toast
      </button>
      <button className={demoStyles.Button} type="button" onClick={showGlobalToast}>
        Show global toast
      </button>
      <ToastPromiseExample />
    </div>
  );
}

function Toasts() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => (
    <Toast.Root key={toast.id} toast={toast} className={demoStyles.Toast}>
      <Toast.Content className={demoStyles.Content}>
        <div className={demoStyles.Text}>
          <Toast.Title className={demoStyles.Title} />
          <Toast.Description className={demoStyles.Description} />
        </div>
        {toast.type === 'undo' && (
          <button
            className={demoStyles.Button}
            type="button"
            onClick={() => alert('Action undone')}
          >
            Undo
          </button>
        )}
        <Toast.Close className={demoStyles.Close} aria-label="Close">
          ×
        </Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ));
}

function ToastPromiseExample() {
  const toastManager = Toast.useToastManager();

  const handlePromiseClick = () => {
    toastManager
      .promise(fetchUserData(), {
        loading: 'Fetching user data…',
        success: 'User data loaded!',
        error: 'Failed to load user data',
      })
      .then((data) => {
        console.log('User data:', data);
      })
      .catch((err) => {
        console.error('Error handled:', err);
      });
  };

  return (
    <button className={demoStyles.Button} type="button" onClick={handlePromiseClick}>
      Show promise toast
    </button>
  );
}
