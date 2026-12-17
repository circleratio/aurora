import { clampState, initialState, type ViewState } from './state';

/** Delay after the last change before the full-quality pass. */
const SETTLE_MS = 150;

export interface Store {
  get: () => ViewState;
  update: (change: (s: ViewState) => ViewState) => void;
  /** Schedules a redraw without changing the state. */
  refresh: () => void;
}

/**
 * Holds the view state. `render` runs at most once per animation frame while
 * values change; `settle` runs once after the changes stop.
 */
export function createStore(render: (s: ViewState) => void, settle: (s: ViewState) => void): Store {
  let state = initialState();
  let frame = 0;
  let timer = 0;
  const refresh = () => {
    if (!frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        render(state);
      });
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => settle(state), SETTLE_MS);
  };
  return {
    get: () => state,
    update: (change) => {
      state = clampState(change(state));
      refresh();
    },
    refresh,
  };
}
