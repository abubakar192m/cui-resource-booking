const listeners = new Set();

export const pulseBus = {
  emit(equipmentId) {
    listeners.forEach((fn) => fn(equipmentId));
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
