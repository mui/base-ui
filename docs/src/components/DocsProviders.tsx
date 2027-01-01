import * as React from 'react';
import { Tooltip } from '@base-ui/react/tooltip';
import { PackageManagerSnippetProvider } from 'docs/src/blocks/PackageManagerSnippet/PackageManagerSnippetProvider';
import { CodeComponentsProvider } from 'docs/src/code-components';
import { HashNavigationProvider } from 'docs/src/components/HashNavigation';
import { TypePreviewProvider } from 'docs/src/components/TypeRef';

export function DocsProviders({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip.Provider delay={350}>
      <CodeComponentsProvider>
        <TypePreviewProvider>
          <HashNavigationProvider>
            <PackageManagerSnippetProvider defaultValue="npm">
              {children}
            </PackageManagerSnippetProvider>
          </HashNavigationProvider>
        </TypePreviewProvider>
      </CodeComponentsProvider>
    </Tooltip.Provider>
  );
}
