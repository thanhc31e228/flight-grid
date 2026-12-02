import { Crosshair, LocateFixed, Maximize, Minimize } from "lucide-react";
import { useEffect, useState } from "react";

export type FocusMode = "center" | "aircraft" | null;

type Props = {
  onCenter: () => void;
  onFocusAircraft: () => void;
  canFocusAircraft: boolean;
  focusMode: FocusMode;
};

const buttonClass =
  "flex h-9 w-9 items-center justify-center " +
  "transition-colors text-gray-700 hover:bg-gray-100 " +
  "disabled:cursor-not-allowed disabled:opacity-40 " +
  "focus-visible:outline focus-visible:outline-2";

const activeClass = "bg-blue-100 text-blue-600 hover:bg-blue-200";

export default function MapTools({
  onCenter,
  onFocusAircraft,
  canFocusAircraft,
  focusMode,
}: Props) {
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);

  const [error, setError] = useState("");

  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);

    document.addEventListener("fullscreenchange", sync);

    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggleFullscreen = async () => {
    setError("");

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      setError("Không thể chuyển chế độ toàn màn hình.");
    }
  };

  const isCenterActive = focusMode === "center";
  const isAircraftActive = focusMode === "aircraft";

  return (
    <div className="pointer-events-auto relative shrink-0">
      <div className="flex flex-col divide-y divide-gray-200 overflow-hidden rounded-md border border-gray-300 bg-white">
        {/* Focus về tâm */}
        <button
          type="button"
          className={`${buttonClass} ${isCenterActive ? activeClass : ""}`}
          onClick={onCenter}
          aria-pressed={isCenterActive}
          title={isCenterActive ? "Khôi phục mức zoom" : "Về tâm bản đồ"}
          aria-label="Về tâm bản đồ"
        >
          <Crosshair size={17} />
        </button>

        {/* Focus tọa độ cuối máy bay */}
        <button
          type="button"
          className={`${buttonClass} ${isAircraftActive ? activeClass : ""}`}
          disabled={!canFocusAircraft && !isAircraftActive}
          onClick={onFocusAircraft}
          aria-pressed={isAircraftActive}
          title={
            isAircraftActive ? "Khôi phục mức zoom" : "Đến tọa độ cuối của Tốp"
          }
          aria-label="Đến tọa độ cuối của Tốp"
        >
          <LocateFixed size={17} />
        </button>

        {/* Toàn màn hình */}
        <button
          type="button"
          className={buttonClass}
          onClick={toggleFullscreen}
          disabled={!document.fullscreenEnabled && !fullscreen}
          title={fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
          aria-label={fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
        >
          {fullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="absolute right-0 top-full mt-1 w-48 rounded border border-gray-200 bg-white p-2 text-xs text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
}
