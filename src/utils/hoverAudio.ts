export function createHoverAudio(
  onPlay: (files: string[]) => void | Promise<void>,
  onStop: () => void,
  delay = 500,
) {
  let currentKey: string | null = null;

  let timer: ReturnType<typeof setTimeout> | null = null;

  let disposed = false;

  const reset = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }

    if (currentKey !== null) {
      currentKey = null;
      onStop();
    }
  };

  const hover = (key: string, files: string[]) => {
    if (disposed || currentKey === key) return;

    reset();

    currentKey = key;

    timer = setTimeout(() => {
      timer = null;

      if (disposed || currentKey !== key) return;

      Promise.resolve()
        .then(() => onPlay(files))
        .catch((error) => {
          console.error("[HOVER AUDIO ERROR]", error);
        });
    }, delay);
  };

  const dispose = () => {
    disposed = true;
    reset();
  };

  return {
    hover,
    reset,
    dispose,
  };
}
