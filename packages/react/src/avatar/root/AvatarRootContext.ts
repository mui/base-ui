'use client';
import * as React from 'react';
import type { ImageLoadingStatus } from './AvatarRoot';

export interface AvatarRootContext {
  imageLoadingStatus: ImageLoadingStatus;
  setImageLoadingStatus: React.Dispatch<React.SetStateAction<ImageLoadingStatus>>;
  // Whether an image request has started. A missing `src` also reports `error`, so the
  // fallback needs this to tell a failed request apart from a source that has not arrived yet.
  imageRequestStarted: boolean;
  setImageRequestStarted: React.Dispatch<React.SetStateAction<boolean>>;
}

export const AvatarRootContext = React.createContext<AvatarRootContext | undefined>(undefined);

export function useAvatarRootContext() {
  const context = React.useContext(AvatarRootContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: AvatarRootContext is missing. Avatar parts must be placed within <Avatar.Root>.',
    );
  }
  return context;
}
