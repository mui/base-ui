import * as React from 'react';
import { Tree } from '../../../src/tree';

export function App() {
  return (
    <Tree.Root defaultItems={[]}>
      <Tree.List>
        {(item) => (
          <Tree.Item value={item.value}>
            <Tree.Checkbox>
              <Tree.CheckboxIndicator />
            </Tree.Checkbox>
            <Tree.Summary>{item.label}</Tree.Summary>
          </Tree.Item>
        )}
      </Tree.List>
      <Tree.Empty />
    </Tree.Root>
  );
}
