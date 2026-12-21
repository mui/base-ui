'use client';

import * as React from 'react';
import clsx from 'clsx';
import type { TypeRefProps } from '@mui/internal-docs-infra/useType';
import { ActiveTypeSlugContext, TypeDeclarationsContext, toIdentifier } from './TypePreviewContext';

import './TypeRef.css';

/**
 * Renders a type reference as a link to the type's documentation.
 * `TypePreviewProvider` previews the declaration in a popover when the page renders one.
 *
 * Inside the preview of the same type (self-reference), renders a plain span.
 */
export function TypeRef({ href, name, className, children }: TypeRefProps) {
  const declaration = React.useContext(TypeDeclarationsContext).get(toIdentifier(name));
  const activeSlug = React.useContext(ActiveTypeSlugContext);

  if (!declaration) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }

  if (declaration.slug === activeSlug) {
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
