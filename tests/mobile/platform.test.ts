import { describe, expect, it } from 'vitest';
import { isNativeApp } from '../../src/mobile/platform';

describe('isNativeApp', () => {
  it('is true only when Capacitor reports a native platform', () => {
    expect(isNativeApp({ Capacitor: { isNativePlatform: () => true } })).toBe(true);
    expect(isNativeApp({ Capacitor: { isNativePlatform: () => false } })).toBe(false);
  });

  it('calls the check on the Capacitor object', () => {
    const Capacitor = {
      native: true,
      isNativePlatform(this: { native: boolean }) {
        return this.native;
      },
    };
    expect(isNativeApp({ Capacitor })).toBe(true);
  });

  it('is false in a browser without Capacitor or with an unexpected object', () => {
    expect(isNativeApp({})).toBe(false);
    expect(isNativeApp({ Capacitor: {} })).toBe(false);
    expect(isNativeApp({ Capacitor: { isNativePlatform: true } })).toBe(false);
    expect(isNativeApp({ Capacitor: { isNativePlatform: () => 'yes' } })).toBe(false);
  });

  it('reads the global object by default', () => {
    expect(isNativeApp()).toBe(false);
  });
});
