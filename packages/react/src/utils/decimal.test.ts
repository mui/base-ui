import { describe, expect, it } from 'vitest';
import { addDecimalValues } from './decimal';

describe('addDecimalValues', () => {
  it('rounds the sum to the greater precision of its operands', () => {
    expect(addDecimalValues(0.1, 0.2)).toBe(0.3);
    expect(addDecimalValues(1.25, -0.1)).toBe(1.15);
  });

  it('keeps integer sums exact', () => {
    expect(addDecimalValues(20, -5)).toBe(15);
  });

  it('handles values written in exponential notation', () => {
    expect(addDecimalValues(1e-7, 2e-7)).toBe(3e-7);
  });
});
