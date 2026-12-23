import { useEffect, useSyncExternalStore } from "react";

import { Siren, WifiOff } from "lucide-react";
import { alarmService } from "../services/alarm/alarm.service";
import { speechService } from "../services/speech.service";

export default function AlarmButton() {
  // Trạng thái báo động trên server
  const { active, connected } = useSyncExternalStore(
    alarmService.subscribe,
    alarmService.getState,
  );

  // Trạng thái phát âm thanh tại máy này
  const sirenState = useSyncExternalStore(
    speechService.subscribeSiren,
    speechService.getSirenState,
  );

  const isActive = active === true;

  const isAudioPlaying = sirenState === "playing";

  const disabled = !connected || active === null;

  useEffect(() => {
    // Tải trước file âm thanh
    speechService.preload(["siren"]).catch(console.error);

    // Mở khóa âm thanh khi người dùng tương tác
    window.addEventListener("pointerdown", alarmService.unlockAudio);

    window.addEventListener("keydown", alarmService.unlockAudio);

    return () => {
      window.removeEventListener("pointerdown", alarmService.unlockAudio);

      window.removeEventListener("keydown", alarmService.unlockAudio);
    };
  }, []);

  const handleToggle = () => {
    alarmService.unlockAudio();

    try {
      alarmService.toggle();
    } catch (error) {
      console.error("Không thể gửi báo động:", error);
    }
  };

  const title = !connected
    ? "WebSocket chưa kết nối"
    : active === null
      ? "Đang đồng bộ báo động"
      : isActive
        ? isAudioPlaying
          ? "Dừng báo động toàn hệ thống"
          : "Đang báo động - âm thanh chưa phát"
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
