import type { PasswordFieldPreview as PasswordField } from '@base-ui/react/password-field';
import { REASONS } from '../../internals/reasons';

type PasswordFieldRevealedChangeHandler = NonNullable<PasswordField.Root.Props['onRevealedChange']>;

const handleRevealedChange: PasswordFieldRevealedChangeHandler = (_revealed, details) => {
  if (details.reason === REASONS.formSubmit) {
    const event: SubmitEvent = details.event;
    void event.submitter;
  }

  if (details.reason === REASONS.formReset) {
    // @ts-expect-error a reset is not a submit event
    const event: SubmitEvent = details.event;
    void event;
  }
};

void handleRevealedChange;
