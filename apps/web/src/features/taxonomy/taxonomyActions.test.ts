import { describe, expect, it } from 'vite-plus/test';
import { errorKey } from './taxonomyActions';

describe('errorKey', () => {
  it('maps known codes', () => {
    expect(errorKey('name_taken')).toBe('chat.action.nameTaken');
    expect(errorKey('category_deleted')).toBe('taxonomy.errors.categoryDeleted');
    expect(errorKey('invalid_name')).toBe('taxonomy.errors.invalidName');
  });
  it('falls back to generic', () => {
    expect(errorKey('boom')).toBe('taxonomy.errors.generic');
    expect(errorKey(undefined)).toBe('taxonomy.errors.generic');
    expect(errorKey('toString')).toBe('taxonomy.errors.generic');
  });
});
