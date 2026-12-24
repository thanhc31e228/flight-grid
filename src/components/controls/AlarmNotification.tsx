import { useEffect, useState, useSyncExternalStore } from "react";

import { createPortal } from "react-dom";

import { Siren, CheckCircle2, VolumeX } from "lucide-react";
import { alarmService } from "../../services/alarm/alarm.service";

type AlarmModalProps = {
  isSender: boolean;
  updatedBy: string | null;
};

function AlarmModal({ isSender, updatedBy }: AlarmModalProps) {
  const [visible, setVisible] = useState(false);

  // Animation xuất hiện
  useEffect(() => {
    let secondFrame = 0;

    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        setVisible(true);
      });
    });

    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, []);

  return createPortal(
    <div
      className={`
        pointer-events-none
        fixed inset-0 z-[9999]
        flex items-center justify-center
        bg-black/20 p-4
        motion-safe:transition-opacity
        motion-safe:duration-200
        ${visible ? "opacity-100" : "motion-safe:opacity-0"}
      `}
    >
      <div
        role="dialog"
        aria-labelledby="alarm-title"
        className={`
          pointer-events-auto
          w-full max-w-xs
          rounded-lg border border-gray-200
          bg-white p-4 shadow-lg
          motion-safe:transition-transform
          motion-safe:duration-200
          motion-safe:ease-out
          ${
            visible
              ? "scale-100 translate-y-0"
              : "motion-safe:scale-95 motion-safe:translate-y-2"
          }
        `}
      >
        {/* Tiêu đề */}
        <div className="flex items-center gap-2">
          {isSender ? (
            <CheckCircle2 size={22} className="shrink-0 text-green-600" />
          ) : (
            <Siren size={22} className="shrink-0 text-red-600" />
          )}

          <h2
            id="alarm-title"
            className="text-base font-semibold text-gray-800"
          >
            {isSender ? "Đã phát báo động" : "Thông báo báo động"}
          </h2>
        </div>

        {/* Nội dung */}
        <div className="my-4 text-sm text-gray-600">
          {isSender ? (
            <p>Đã gửi tín hiệu báo động đến hệ thống.</p>
          ) : (
            <p>
              Người phát:{" "}
              <span className="break-words font-semibold text-gray-900">
                {updatedBy || "Không xác định"}
              </span>
            </p>
          )}
        </div>

        {/* Các nút điều khiển */}
        <div className="flex flex-col gap-2">
          {/* Chỉ máy phát có nút tắt thông báo */}
          {isSender && (
            <button
              type="button"
              onClick={alarmService.dismissNotification}
              className="
                w-full rounded-md border
                border-gray-300 bg-white
                px-3 py-2 text-sm font-medium
                text-gray-700 transition-colors
                hover:bg-gray-100
              "
            >
              Tắt thông báo
            </button>
          )}

          {/* Tắt âm thanh và ẩn thông báo */}
          <button
            type="button"
            onClick={alarmService.muteLocal}
            className="
    flex w-full items-center justify-center gap-2
    rounded-md border border-gray-300 bg-gray-100
    px-3 py-2 text-sm font-medium text-gray-700
    transition-colors duration-150
    hover:bg-gray-200
    active:bg-gray-300
  "
          >
            <VolumeX size={16} />

            {isSender
              ? "Tắt âm thanh và thông báo"
              : "Xác nhận và tắt âm thanh"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function AlarmNotification() {
  const { notificationVisible, isSender, updatedBy, version } =
    useSyncExternalStore(alarmService.subscribe, alarmService.getState);

  if (!notificationVisible) return null;

  return <AlarmModal key={version} isSender={isSender} updatedBy={updatedBy} />;
}
