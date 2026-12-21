'use client';

import * as React from 'react';
import clsx from 'clsx';
import type { TypeRefProps } from '@mui/internal-docs-infra/useType';
import {
  PreviewedTypeSlugsContext,
  TypeDeclarationsContext,
  toIdentifier,
} from './TypePreviewContext';

import './TypeRef.css';

/**
 * Renders a type reference as a link to the type's documentation.
 * `TypePreviewProvider` previews the declaration in a popover when the page renders one.
 *
 * Inside a preview of the same type, directly or through other previews, renders a plain span.
 */
export function TypeRef({ href, name, className, children }: TypeRefProps) {
  const declaration = React.useContext(TypeDeclarationsContext).get(toIdentifier(name));
  const previewedSlugs = React.useContext(PreviewedTypeSlugsContext);

  if (!declaration) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }

  if (previewedSlugs.has(declaration.slug)) {
    return <span className={className}>{children}</span>;
  }

  return (
    <a
      href={`#${declaration.slug}`}
      className={clsx(className, 'TypeRefTrigger')}
      aria-haspopup="dialog"
      // `TypePreviewProvider` sets this to `true` on the open link directly, so opening a preview
      // doesn't re-render every reference on the page.
      aria-expanded={false}
    >
      {children}
    </a>
  );
}
