import { describe, expect, it, vi } from 'vite-plus/test';
import { apiLocale, i18n, i18nReady, localToday } from './i18n';

describe('i18n lazy English', () => {
  it('starts in Hebrew and loads English on demand', async () => {
    await i18nReady;
    await i18n.changeLanguage('he');
    expect(i18n.hasResourceBundle('en', 'translation')).toBe(false);
    await i18n.changeLanguage('en');
    expect(i18n.hasResourceBundle('en', 'translation')).toBe(true);
    expect(i18n.t('app.name')).not.toBe('app.name');
    await i18n.changeLanguage('he');
  });

  it('formats the Hebrew search status for exactly 2 notes', async () => {
    await i18nReady;
    await i18n.changeLanguage('he');
    expect(i18n.t('filters.found', { count: 2 })).toBe('נמצאו 2 פתקים');
  });
});

describe('apiLocale', () => {
  it('maps known languages and falls back to Hebrew', () => {
    expect(apiLocale('en')).toBe('en');
    expect(apiLocale('he')).toBe('he');
    expect(apiLocale('fr')).toBe('he');
    expect(apiLocale('en-US')).toBe('he');
  });
});

describe('localToday', () => {
  it('is the local calendar day as YYYY-MM-DD', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 23, 30));
    expect(localToday()).toBe('2026-01-05');
    vi.useRealTimers();
  });
});
