import * as React from 'react';
import { expectType } from '#test-utils';
import { ContextMenu } from '@base-ui/react/context-menu';
import { Menu } from '@base-ui/react/menu';

type Sort = 'name' | 'date';

declare const sort: Sort;
declare const groupRef: React.RefObject<HTMLDivElement | null>;

<Menu.RadioGroup ref={groupRef} value={sort} />;

<Menu.RadioGroup<Sort>
  onValueChange={(value) => {
    expectType<Sort, typeof value>(value);
  }}
/>;

// @ts-expect-error defaultValue must match the explicit group value type
<Menu.RadioGroup<Sort> defaultValue="other" />;

<Menu.RadioGroup
  value={sort}
  onValueChange={(value) => {
    expectType<Sort, typeof value>(value);
  }}
/>;

<Menu.RadioGroup
  defaultValue={'name' as const}
  onValueChange={(value) => {
    expectType<'name', typeof value>(value);
  }}
/>;

<ContextMenu.RadioGroup
  value={sort}
  onValueChange={(value) => {
    expectType<Sort, typeof value>(value);
  }}
/>;

<Menu.RadioGroup
  onValueChange={(value) => {
    expectType<any, typeof value>(value);
  }}
/>;

function MenuRadioGroupWrapper(props: React.ComponentProps<typeof Menu.RadioGroup>) {
  return <Menu.RadioGroup {...props} />;
}

<MenuRadioGroupWrapper
  value={sort}
  onValueChange={(value: Sort) => {
    expectType<Sort, typeof value>(value);
  }}
/>;

function ContextMenuRadioGroupWrapper(
  props: React.ComponentPropsWithoutRef<typeof ContextMenu.RadioGroup>,
) {
  return <ContextMenu.RadioGroup {...props} />;
}

<ContextMenuRadioGroupWrapper
  value={sort}
  onValueChange={(value: Sort) => {
    expectType<Sort, typeof value>(value);
  }}
/>;
