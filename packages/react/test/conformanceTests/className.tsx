import * as React from 'react';
import { expect, describe, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import type {
  ConformantComponentProps,
  BaseUiConformanceTestsOptions,
} from '../describeConformance';
import { throwMissingPropError } from './utils';

export function testClassName(
  element: React.ReactElement<ConformantComponentProps>,
  getOptions: () => BaseUiConformanceTestsOptions,
) {
  describe('prop: className', () => {
    const { render } = getOptions();

    if (!render) {
      throwMissingPropError('render');
    }

    it('should apply the className to the root element when passed as a string', async () => {
      await render(React.cloneElement(element, { className: 'test-class', 'data-testid': 'root' }));
      expect(screen.getByTestId('root')).toHaveClass('test-class');
    });

    it('applies `className` and `style` functions once', async () => {
      await render(
        React.cloneElement(element, {
          className: () => 'test-class',
          style: () => ({ color: 'red' }),
          'data-testid': 'root',
        }),
      );

      const root = screen.getByTestId('root');
      const classNames = root.getAttribute('class')!.split(' ');
      expect(classNames.filter((name) => name === 'test-class')).toHaveLength(1);
      expect(root.getAttribute('class')).not.toContain('=>');
      expect(root.style.color).toBe('red');
    });
  });
}
