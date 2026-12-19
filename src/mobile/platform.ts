/** The part of the object that Capacitor puts on the page inside the Android app. */
interface CapacitorGlobal {
  isNativePlatform?: unknown;
}

/** True when the page runs inside the Android app rather than in a browser. */
export function isNativeApp(scope: { Capacitor?: CapacitorGlobal } = globalThis as { Capacitor?: CapacitorGlobal }): boolean {
  const check = scope.Capacitor?.isNativePlatform;
  return typeof check === 'function' && check.call(scope.Capacitor) === true;
}
