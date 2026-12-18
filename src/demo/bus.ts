/* Demo mode: carries "live" chat events from the demo router to the stand-in socket. */
type Listener = (event: string, payload: unknown) => void;

const listeners = new Set<Listener>();

export const demoBus = {
  on(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  emit(event: string, payload: unknown): void {
    listeners.forEach((l) => l(event, payload));
  },
};
