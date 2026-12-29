import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { MenuFilterPopup } from './MenuFilterPopup';
import { MenuFilterList } from './MenuFilterList';
import { MenuFilterGroup, MenuFilterRadioGroup } from './MenuFilterGroup';
import { useFilterDropdownItem } from '../../filter-dropdown/item/useFilterDropdownItem';
import { useMenuFilterSubmenuTrigger } from './useMenuFilterSubmenuTrigger';
import { useVirtualFocusParentHandoff } from './useVirtualFocusParentHandoff';
import type { MenuFilterImpl, MenuFilterItemResult } from './MenuFilterContext';

export const MENU_FILTER_IMPL: MenuFilterImpl = {
  Popup: MenuFilterPopup,
  List: MenuFilterList,
  Group: MenuFilterGroup,
  RadioGroup: MenuFilterRadioGroup,
  useItem({ label, children, render }, forwardedRef, scope) {
    const useItem =
      scope === 'submenu-trigger' ? useMenuFilterSubmenuTrigger : useFilterDropdownItem;
    const item: MenuFilterItemResult = useItem({ label, children, render });
    const ref = useMergedRefs(forwardedRef, item.ref);
    return { visible: item.visible, ref, props: item.props };
  },
  useParentHandoff: useVirtualFocusParentHandoff,
};
