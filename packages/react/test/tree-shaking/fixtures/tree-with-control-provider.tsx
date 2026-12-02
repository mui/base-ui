import * as React from 'react';
import { Tree } from '../../../src/tree';

export function App() {
  return (
    <Tree.ControlProvider>
      <Tree.Root defaultItems={[]}>
        <Tree.List>
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.Cell>
                <Tree.Checkbox>
                  <Tree.CheckboxIndicator />
                </Tree.Checkbox>
                {item.label}
                <Tree.CellButton>Info</Tree.CellButton>
              </Tree.Cell>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ControlProvider>
  );
}
