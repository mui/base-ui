import { expect, describe, it, vi, beforeEach, afterEach } from 'vitest';
import formatErrorMessage, { createFormatErrorMessage } from './formatErrorMessage';
import { isJSDOM } from './testUtils';

describe('formatErrorMessage', () => {
  describe('in development', () => {
    it('fills the message template with the runtime values', () => {
      expect(formatErrorMessage(3, 'red', 'blue', 'Unsupported %s color, use %s.')).toBe(
        'Base UI error #3: Unsupported red color, use blue.',
      );
    });

    it('returns a message without runtime values unchanged', () => {
      expect(formatErrorMessage(1, 'Expected a ref.')).toBe('Base UI error #1: Expected a ref.');
    });
  });

  // The browser build replaces `process.env.NODE_ENV` at build time, so only jsdom can stub it.
  describe.skipIf(!isJSDOM)('in production', () => {
    beforeEach(() => {
      vi.stubEnv('NODE_ENV', 'production');
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    describe('default export', () => {
      it('formats error message with code only', () => {
        const result = formatErrorMessage(123);
        expect(result).toBe(
          'Base UI error #123; visit https://base-ui.com/production-error?code=123 for the full message.',
        );
      });

      it('formats error message with code and args', () => {
        const result = formatErrorMessage(456, 'arg1', 'arg2');
        expect(result).toBe(
          'Base UI error #456; visit https://base-ui.com/production-error?code=456&args%5B%5D=arg1&args%5B%5D=arg2 for the full message.',
        );
      });
    });

    describe('createFormatErrorMessage', () => {
      it('creates a formatter with custom URL and prefix', () => {
        const customFormatter = createFormatErrorMessage(
          'https://example.com/errors',
          'My Library',
        );
        const result = customFormatter(789);
        expect(result).toBe(
          'My Library error #789; visit https://example.com/errors?code=789 for the full message.',
        );
      });

      it('creates a formatter that handles args correctly', () => {
        const customFormatter = createFormatErrorMessage(
          'https://custom.dev/error-page',
          'Custom UI',
        );
        const result = customFormatter(100, 'foo', 'bar');
        expect(result).toBe(
          'Custom UI error #100; visit https://custom.dev/error-page?code=100&args%5B%5D=foo&args%5B%5D=bar for the full message.',
        );
      });

      it('handles special characters in args', () => {
        const customFormatter = createFormatErrorMessage('https://example.com/errors', 'Test');
        const result = customFormatter(1, 'hello world', 'foo&bar');
        expect(result).toBe(
          'Test error #1; visit https://example.com/errors?code=1&args%5B%5D=hello+world&args%5B%5D=foo%26bar for the full message.',
        );
      });
    });
  });
});
