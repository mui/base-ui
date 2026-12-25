import { NavigationMenu } from '@base-ui/react/navigation-menu';

export default function SiteNavigation() {
  return (
    <NavigationMenu.Root delay={50} closeDelay={50} style={{ padding: 40 }}>
      <NavigationMenu.List style={{ display: 'flex', gap: 40 }}>
        {['Products', 'Docs'].map((name) => (
          <NavigationMenu.Item key={name} value={name}>
            <NavigationMenu.Trigger>{name}</NavigationMenu.Trigger>
            <NavigationMenu.Content style={{ width: 260, height: 90 }}>
              <NavigationMenu.Link href={`#${name}`}>All {name.toLowerCase()}</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
      <NavigationMenu.Portal>
        <NavigationMenu.Positioner sideOffset={16} align="start">
          <NavigationMenu.Popup>
            <NavigationMenu.Viewport />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  );
}
