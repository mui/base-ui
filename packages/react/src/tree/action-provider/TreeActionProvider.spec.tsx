import { expectType } from '#test-utils';
import { Tree } from '..';

const list = <Tree.List aria-label="Files">{() => null}</Tree.List>;

<Tree.ActionProvider>
  <Tree.Root
    items={[]}
    multiple
    onSelectedValueChange={(selected) => {
      expectType<(string | number)[], typeof selected>(selected);
    }}
  >
    {list}
  </Tree.Root>
</Tree.ActionProvider>;

<Tree.FilterProvider>
  <Tree.ActionProvider>
    <Tree.Root items={[]}>{list}</Tree.Root>
  </Tree.ActionProvider>
</Tree.FilterProvider>;

<Tree.ActionProvider>
  <Tree.FilterProvider>
    <Tree.Root items={[]}>{list}</Tree.Root>
  </Tree.FilterProvider>
</Tree.ActionProvider>;

// @ts-expect-error The provider takes no props other than `children`.
<Tree.ActionProvider items={[]}>{list}</Tree.ActionProvider>;
