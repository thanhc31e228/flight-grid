import { useEffect, useRef, useState } from "react";

type Props = {
  speed?: number; // m/s
};

export default function AnimatedSpeed({ speed }: Props) {
  const target = Math.round((speed ?? 0) * 3.6);

  const [displaySpeed, setDisplaySpeed] = useState(target);

  const [direction, setDirection] = useState<"up" | "down" | null>(null);

  const currentRef = useRef(target);
  const elementRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const from = currentRef.current;
    const to = target;

    if (from === to) return;

    const duration = 450;
    const start = performance.now();

    let frameId = 0;

    setDirection(to > from ? "up" : "down");

    const animation = elementRef.current?.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.18)", offset: 0.35 },
        { transform: "scale(0.97)", offset: 0.7 },
        { transform: "scale(1)" },
      ],
      {
        duration: 450,
        easing: "ease-out",
      },
    );

    function animate(now: number) {
      const progress = Math.min((now - start) / duration, 1);

      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);

      const value = from + (to - from) * eased;

      currentRef.current = value;
      setDisplaySpeed(Math.round(value));

      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      } else {
        currentRef.current = to;
        setDisplaySpeed(to);
      }
    }

    frameId = requestAnimationFrame(animate);

    const timeout = window.setTimeout(() => {
      setDirection(null);
    }, 700);

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(timeout);
      animation?.cancel();
    };
  }, [target]);

  if (speed == null) {
    return <span>—</span>;
  }

  return (
    <span
      ref={elementRef}
      className={`
        inline-flex origin-right items-center gap-1
        whitespace-nowrap font-semibold tabular-nums
        transition-colors duration-300
        ${
          direction === "up"
            ? "text-green-600"
            : direction === "down"
              ? "text-orange-600"
              : "text-gray-900"
        }
      `}
    >
      {direction === "up" && <span>↑</span>}
      {direction === "down" && <span>↓</span>}

      <span>{displaySpeed}</span>

      <span className="text-[10px] font-normal">km/h</span>
    </span>
  );
}
