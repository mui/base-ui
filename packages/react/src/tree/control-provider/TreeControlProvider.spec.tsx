import { expectType } from '#test-utils';
import { Tree } from '..';

const list = <Tree.List aria-label="Files">{() => null}</Tree.List>;

// The provider leaves the root's inference alone.
<Tree.ControlProvider>
  <Tree.Root
    items={[]}
    multiple
    onSelectedItemsChange={(selected) => {
      expectType<(string | number)[], typeof selected>(selected);
    }}
  >
    {list}
  </Tree.Root>
</Tree.ControlProvider>;

// It combines with the filter provider, in either order.
<Tree.FilterProvider>
  <Tree.ControlProvider>
    <Tree.Root items={[]}>{list}</Tree.Root>
  </Tree.ControlProvider>
</Tree.FilterProvider>;

<Tree.ControlProvider>
  <Tree.FilterProvider>
    <Tree.Root items={[]}>{list}</Tree.Root>
  </Tree.FilterProvider>
</Tree.ControlProvider>;

// @ts-expect-error The provider takes no props other than `children`.
<Tree.ControlProvider items={[]}>{list}</Tree.ControlProvider>;
