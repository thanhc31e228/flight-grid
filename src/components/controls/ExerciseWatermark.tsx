import { useAppMode } from "../AppModeContext";

export default function ExerciseWatermark() {
  const { isExerciseMode } = useAppMode();

  if (!isExerciseMode) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 flex select-none items-center justify-center overflow-hidden"
    >
      <span
        className="
          -rotate-[25deg]
          whitespace-nowrap
          text-[clamp(48px,10vw,180px)]
          font-black
          tracking-[0.15em]
          text-red-600
          opacity-[0.12]
        "
      >
        BÀI TẬP
      </span>
    </div>
  );
}
