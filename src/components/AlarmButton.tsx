import { useEffect, useSyncExternalStore } from "react";

import { Siren, WifiOff } from "lucide-react";

import { alarmService } from "../services/alarm/alarm.service";
import { speechService } from "../services/speech.service";

export default function AlarmButton() {
  const { active, connected, muted } = useSyncExternalStore(
    alarmService.subscribe,
    alarmService.getState,
  );

  // Báo động chưa được tắt tại máy này
  const isActive = active && !muted;

  const disabled = !connected;

  useEffect(() => {
    speechService.preload(["siren"]).catch(console.error);

    window.addEventListener("pointerdown", alarmService.unlockAudio);

    window.addEventListener("keydown", alarmService.unlockAudio);

    return () => {
      window.removeEventListener("pointerdown", alarmService.unlockAudio);

      window.removeEventListener("keydown", alarmService.unlockAudio);
    };
  }, []);

  const handleToggle = () => {
    try {
      // Nếu chưa báo động thì mở khóa âm thanh
      if (!isActive) {
        alarmService.unlockAudio();
      }

      // Đang báo động -> tắt cục bộ
      // Chưa báo động -> gửi WebSocket
      alarmService.toggle();
    } catch (error) {
      console.error("[ALARM ERROR]", error);
    }
  };

  const title = !connected
    ? "WebSocket chưa kết nối"
    : isActive
      ? "Tắt âm thanh báo động"
      : "Phát báo động toàn hệ thống";

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={isActive}
      className={`
        relative flex h-7 w-7 shrink-0
        items-center justify-center rounded
        transition-colors duration-150
        focus:outline-none
        focus-visible:ring-1
        focus-visible:ring-red-500
        disabled:cursor-not-allowed
        disabled:opacity-40
        ${
          isActive
            ? "bg-red-100 text-red-600 hover:bg-red-200"
            : "text-gray-600 hover:bg-red-50 hover:text-red-600"
        }
      `}
    >
      {!connected ? (
        <WifiOff size={16} />
      ) : (
        <Siren size={17} className={isActive ? "animate-pulse" : ""} />
      )}

      {isActive && (
        <span
          className="
            absolute right-0 top-0
            h-1.5 w-1.5 rounded-full
            bg-red-600
          "
        />
      )}
    </button>
  );
}
