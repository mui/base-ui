'use client';

import * as React from 'react';

export interface TypeDeclaration {
  slug: string;
  name: string;
  formattedCode: React.ReactNode;
}

export type TypeDeclarations = ReadonlyMap<string, TypeDeclaration>;

/** References use either the namespaced name (`Dialog.Root.State`) or the identifier in code. */
export function toIdentifier(name: string) {
  return name.replaceAll('.', '');
}

/** The type declarations rendered on the page, by identifier. */
export const TypeDeclarationsContext = React.createContext<TypeDeclarations>(new Map());

/** Makes type declarations available for previews. Returns a function that removes them. */
export const RegisterTypeDeclarationsContext = React.createContext<
  (declarations: TypeDeclaration[]) => () => void
>(() => () => {});

/** The slugs of the types previewed around a reference, so it doesn't preview them again. */
export const PreviewedTypeSlugsContext = React.createContext<ReadonlySet<string>>(new Set());
