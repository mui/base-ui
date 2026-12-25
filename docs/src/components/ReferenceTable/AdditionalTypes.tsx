'use client';

import * as React from 'react';
import { Link } from '../Link';
import { Code } from '../Code';
import { useCanGoBack } from '../HashNavigation';
import * as CodeBlock from '../CodeBlock';
import { RegisterTypeDeclarationsContext } from '../TypeRef';

export type AdditionalType = { name: string; slug: string } & (
  | { reExportOf: { name: string; slug: string; suffix: string } }
  | { formattedCode: React.ReactNode }
);

export function AdditionalTypes({
  data,
  multiple,
  show,
}: {
  data: AdditionalType[];
  multiple?: boolean;
  show?: string[];
}) {
  const registerDeclarations = React.useContext(RegisterTypeDeclarationsContext);
  React.useEffect(
    () => registerDeclarations(data.filter((type) => 'formattedCode' in type)),
    [registerDeclarations, data],
  );
  const canGoBack = useCanGoBack();
  const handleBack = React.useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    history.back();
  }, []);

  return (
    <React.Fragment>
      {data.map((additionalType) => (
        <div
          key={additionalType.name}
          id={additionalType.slug}
          className="AdditionalTypeWrapper"
          data-shown={show?.includes(additionalType.slug) ? 'true' : undefined}
        >
          <h3 className="ReferenceSectionHeading AdditionalTypeHeading">
            {additionalType.name}
            <a
              href="#"
              className="AdditionalTypeBackLink"
              data-hidden={show?.includes(additionalType.slug) ? 'true' : undefined}
              onClick={canGoBack ? handleBack : undefined}
            >
              {canGoBack ? 'Back' : 'Hide'}
            </a>
          </h3>
          {'reExportOf' in additionalType ? (
            <p className="AdditionalTypeReExport">
              Re-Export of{' '}
              <Link href={multiple ? additionalType.reExportOf.slug : '#api-reference'}>
                {additionalType.reExportOf.name}
              </Link>{' '}
              {additionalType.reExportOf.suffix} as{' '}
              <Code>
                <span className="pl-en">{additionalType.name.replaceAll('.', '')}</span>
              </Code>
            </p>
          ) : (
            <CodeBlock.Root className="AdditionalTypeCodeBlock">
              {additionalType.formattedCode}
            </CodeBlock.Root>
          )}
        </div>
      ))}
    </React.Fragment>
  );
}
