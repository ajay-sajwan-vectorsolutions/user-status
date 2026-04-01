import { Cache } from '../src/cache';

describe('Cache', () => {
  it('returns undefined for missing key', () => {
    const cache = new Cache<string>();
    expect(cache.get('missing')).toBeUndefined();
  });

  it('returns value within TTL', () => {
    const cache = new Cache<string>();
    cache.set('key', 'hello', 5000);
    expect(cache.get('key')).toBe('hello');
  });

  it('returns undefined after TTL expires', () => {
    const cache = new Cache<string>();
    cache.set('key', 'hello', -1); // already expired
    expect(cache.get('key')).toBeUndefined();
  });

  it('deletes a key', () => {
    const cache = new Cache<string>();
    cache.set('key', 'hello', 5000);
    cache.delete('key');
    expect(cache.get('key')).toBeUndefined();
  });

  it('clears all keys', () => {
    const cache = new Cache<string>();
    cache.set('a', '1', 5000);
    cache.set('b', '2', 5000);
    cache.clear();
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBeUndefined();
  });

  it('overwrites on second set', () => {
    const cache = new Cache<string>();
    cache.set('key', 'first', 5000);
    cache.set('key', 'second', 5000);
    expect(cache.get('key')).toBe('second');
  });
});
