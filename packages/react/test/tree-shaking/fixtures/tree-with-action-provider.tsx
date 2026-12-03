import * as React from 'react';
import { Tree } from '../../../src/tree';

export function App() {
  return (
    <Tree.ActionProvider>
      <Tree.Root defaultItems={[]}>
        <Tree.List>
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.Checkbox>
                <Tree.CheckboxIndicator />
              </Tree.Checkbox>
              <Tree.Summary>
                <Tree.LinkAction href={`#${item.id}`}>{item.label}</Tree.LinkAction>
              </Tree.Summary>
              <Tree.Action>
                <button type="button">Info</button>
              </Tree.Action>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ActionProvider>
  );
}
