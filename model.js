export const MAX_SECONDS = 599;
export function initialState() { return { seconds: 0, total: 0, doorOpen: false, running: false, done: false, paused: false }; }
export function adjust(state, amount) {
  // While cooking the clock is adjusted without interrupting the current
  // interval. Minus never abruptly cancels a running cycle: it leaves 1 sec.
  const seconds = Math.max(state.running ? 1 : 0, Math.min(MAX_SECONDS, state.seconds + amount));
  const total = state.running ? Math.max(seconds, state.total + (seconds-state.seconds)) : seconds;
  return { ...state, seconds, total, done: false, paused: seconds > 0 && state.paused };
}
export function toggleDoor(state) { return { ...state, doorOpen: !state.doorOpen, running: false, done: false, paused: state.running || state.paused }; }
export function startPause(state) {
  if (state.doorOpen || state.seconds === 0) return state;
  return { ...state, running: !state.running, paused: state.running, done: false, total: Math.max(state.total, state.seconds) };
}
export function stop(state) { return { ...state, running: false, seconds: 0, total: 0, done: false, paused: false }; }
export function tick(state, elapsed = 1) {
  if (!state.running || state.doorOpen) return state;
  const seconds = Math.max(0, state.seconds - Math.max(0, Math.floor(elapsed)));
  return { ...state, seconds, running: seconds > 0, done: seconds === 0, paused: false };
}
export function formatTime(seconds) { return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'); }
