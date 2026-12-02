import * as React from 'react';
import { Tree } from '../../../src/tree';

export function App() {
  return (
    <Tree.ControlProvider>
      <Tree.Root defaultItems={[]}>
        <Tree.List>
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.Checkbox>
                <Tree.CheckboxIndicator />
              </Tree.Checkbox>
              <Tree.Summary>
                <Tree.Link href={`#${item.id}`}>{item.label}</Tree.Link>
              </Tree.Summary>
              <Tree.Control>
                <button type="button">Info</button>
              </Tree.Control>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ControlProvider>
  );
}
