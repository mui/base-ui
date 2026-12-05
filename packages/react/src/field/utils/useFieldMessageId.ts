'use client';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useLabelableContext } from '../../internals/labelable-provider/LabelableContext';

/**
 * Registers `id` as a message that describes the field control while it is defined.
 */
export function useFieldMessageId(id: string | undefined) {
  const { setMessageIds } = useLabelableContext();

  useIsoLayoutEffect(() => {
    if (!id) {
      return undefined;
    }

    setMessageIds((v) => v.concat(id));

    return () => {
      setMessageIds((v) => v.filter((item) => item !== id));
    };
  }, [id, setMessageIds]);
}
