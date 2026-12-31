import type * as React from 'react';
import type {
  UseFloatingOptions as UsePositionOptions,
  UseFloatingReturn as UsePositionReturn,
  VirtualElement,
} from '@floating-ui/react-dom';
import type { BaseUIChangeEventDetails } from '../../src/internals/createBaseUIEventDetails';
import type { PopupInteractionStore } from '../../src/utils/popups/types';

type Prettify<T> = {
  [K in keyof T]: T[K];
} & {};

export type NarrowedElement<T> = T extends Element ? T : Element;

export type ReferenceType = Element | VirtualElement;

export interface ExtendedRefs {
  reference: React.RefObject<ReferenceType | null>;
  floating: React.RefObject<HTMLElement | null>;
  setReference(node: ReferenceType | null): void;
  setFloating(node: HTMLElement | null): void;
  setPositionReference(node: ReferenceType | null): void;
}

export interface ExtendedElements {
  reference: ReferenceType | null;
  floating: HTMLElement | null;
  domReference: NarrowedElement<ReferenceType> | null;
}

export type PopupPositioningContext = Omit<
  UsePositionReturn<ReferenceType>,
  'refs' | 'elements'
> & {
  open: boolean;
  refs: ExtendedRefs;
  elements: ExtendedElements;
  rootStore: PopupInteractionStore;
};

export type UseFloatingReturn = Prettify<
  UsePositionReturn & {
    /**
     * `PopupPositioningContext`
     */
    context: Prettify<PopupPositioningContext>;
    /**
     * Object containing the reference and floating refs and reactive setters.
     */
    refs: ExtendedRefs;
    elements: ExtendedElements;
  }
>;

export interface UseFloatingOptions extends Omit<UsePositionOptions, 'elements'> {
  rootStore?: PopupInteractionStore | undefined;
  /**
   * Object of external elements as an alternative to the `refs` object setters.
   */
  elements?:
    | {
        /**
         * Externally passed reference element. Store in state.
         */
        reference?: ReferenceType | null | undefined;
        /**
         * Externally passed floating element. Store in state.
         */
        floating?: HTMLElement | null | undefined;
      }
    | undefined;
  /**
   * An event callback that is invoked when the floating element is opened or
   * closed.
   */
  onOpenChange?(open: boolean, eventDetails: BaseUIChangeEventDetails<string>): void;
}
