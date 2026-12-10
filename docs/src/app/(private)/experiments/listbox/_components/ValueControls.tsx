'use client';
import * as React from 'react';
import classes from '../listbox.module.css';

/**
 * Buttons that set the value of a controlled listbox from outside it.
 */
export function ValueControls(props: ValueControls.Props) {
  const { multiple, defaultItemId, onSelectAll, onSelectNone, onSelectItem } = props;
  const [itemId, setItemId] = React.useState(defaultItemId);

  return (
    <div className={classes.Controls}>
      <button type="button" className={classes.Button} disabled={!multiple} onClick={onSelectAll}>
        Select all
      </button>
      <button type="button" className={classes.Button} onClick={onSelectNone}>
        Select none
      </button>
      <form
        className={classes.ItemForm}
        onSubmit={(event) => {
          event.preventDefault();
          onSelectItem(itemId.trim());
        }}
      >
        <input
          aria-label="Item ID"
          className={classes.Input}
          value={itemId}
          onChange={(event) => setItemId(event.target.value)}
        />
        <button type="submit" className={classes.Button}>
          Select item
        </button>
      </form>
    </div>
  );
}

export namespace ValueControls {
  export interface Props {
    /** Whether the listbox takes more than one value. */
    multiple: boolean;
    /** The ID the input starts with. */
    defaultItemId: string;
    onSelectAll: () => void;
    onSelectNone: () => void;
    onSelectItem: (itemId: string) => void;
  }
}
