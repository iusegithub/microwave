export const MAX_SECONDS = 599;
export function initialState() { return { seconds: 0, total: 0, doorOpen: false, running: false, done: false }; }
export function adjust(state, amount) {
  if (state.running) return state;
  const seconds = Math.max(0, Math.min(MAX_SECONDS, state.seconds + amount));
  return { ...state, seconds, total: seconds, done: false };
}
export function toggleDoor(state) { return { ...state, doorOpen: !state.doorOpen, running: false, done: false }; }
export function startPause(state) {
  if (state.doorOpen || state.seconds === 0) return state;
  return { ...state, running: !state.running, done: false, total: Math.max(state.total, state.seconds) };
}
export function stop(state) { return { ...state, running: false, seconds: 0, total: 0, done: false }; }
export function tick(state, elapsed = 1) {
  if (!state.running || state.doorOpen) return state;
  const seconds = Math.max(0, state.seconds - Math.max(0, Math.floor(elapsed)));
  return { ...state, seconds, running: seconds > 0, done: seconds === 0 };
}
export function formatTime(seconds) { return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'); }
