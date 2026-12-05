import { useRef, useState, type ChangeEvent, type FormEvent } from "react";

import type { AircraftSide } from "./factory/aircraft.factory";
import { useAirCraftContext } from "../../context/MakerContext";
import { useMapContext } from "../../context/MapContext";
import { usePick } from "../MapTiler/utils/pick.store";
import { useActiveAircrafts } from "../../hooks/useActiveAircrafts";

const SIDE_LABEL: Record<AircraftSide, string> = {
  friendly: "ta",
  enemy: "địch",
};

// ======================================
// TIME UTILS
// ======================================

function getCurrentTime(): string {
  const now = new Date();

  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");

  return `${hours}${minutes}`;
}

function normalizeTime(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);

  return digits.padStart(4, "0");
}

function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3])[0-5]\d$/.test(value);
}

// ======================================
// PROPS
// ======================================

type Props = {
  side: AircraftSide;
  onBack: () => void;
};

export default function NewAircraftForm({ side, onBack }: Props) {
  const { addAircraft, setAircraftSelected, getAircraftById } =
    useActiveAircrafts();

  const { gridSelected } = useMapContext();

  const pick = usePick();

  // ======================================
  // STATE
  // ======================================

  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);

  const [form, setForm] = useState({
    id: "",
    aircraftCode: "",
    altitude: "",
    appearanceTime: getCurrentTime(),
  });

  // ======================================
  // CHANGE INPUT
  // ======================================

  const change =
    (field: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => {
      let value = e.target.value;

      if (field === "appearanceTime") {
        value = value.replace(/\D/g, "").slice(0, 4);
      }

      setForm((prev) => ({
        ...prev,
        [field]: value,
      }));
    };

  // ======================================
  // SUBMIT
  // ======================================

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (submittingRef.current) return;

    const id = form.id.trim();

    if (!id) {
      alert("Vui lòng nhập số tốp!");
      return;
    }

    // Kiểm tra prefix theo phe
    const expectedPrefix = side === "enemy" ? "4" : "5";

    if (!id.startsWith(expectedPrefix)) {
      alert(
        side === "enemy"
          ? "ID máy bay địch phải bắt đầu bằng số 4!"
          : "ID máy bay ta phải bắt đầu bằng số 5!",
      );

      return;
    }

    // Kiểm tra ID trùng trong state hiện tại
    if (getAircraftById(id)) {
      alert("ID máy bay đã tồn tại!");
      return;
    }

    // Chuẩn hóa thời gian xuất hiện
    const appearanceTime = form.appearanceTime.trim()
      ? normalizeTime(form.appearanceTime)
      : getCurrentTime();

    if (!isValidTime(appearanceTime)) {
      alert("Thời gian xuất hiện không hợp lệ!");
      return;
    }

    // Bắt buộc chọn điểm xuất hiện
    if (!pick) {
      alert("Vui lòng chọn điểm xuất hiện trên bản đồ!");
      return;
    }

    // ======================================
    // CREATE AIRCRAFT
    // ======================================

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const result = await addAircraft({
        id,
        name: id,

        aircraftCode: form.aircraftCode.trim() || "chưa xác định",

        altitude: form.altitude.trim() || "chưa xác định",

        appearanceTime,

        points: [
          {
            lng: pick.lng,
            lat: pick.lat,
            appearanceTime,
            coordinateGridId: gridSelected?.id || "",
          },
        ],
      });

      // Tạo thất bại thì giữ nguyên form
      if (!result) {
        alert(
          "Không thể tạo máy bay! Vui lòng kiểm tra lại thông tin và kết nối máy chủ.",
        );

        return;
      }

      // Chọn máy bay vừa tạo
      setAircraftSelected(result);

      // Đóng form
      onBack();
    } catch (error) {
      console.error("[ADD AIRCRAFT ERROR]", error);

      alert(
        error instanceof Error
          ? error.message
          : "Đã xảy ra lỗi khi tạo máy bay!",
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // ======================================
  // STYLE
  // ======================================

  const inputClass =
    "mt-0.5 w-full rounded-md border border-gray-200 " +
    "px-2 py-1.5 text-sm text-gray-800 outline-none " +
    "focus:border-blue-500 disabled:cursor-not-allowed " +
    "disabled:bg-gray-100";

  // ======================================
  // RENDER
  // ======================================

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-2 px-1 pt-2"
      aria-busy={isSubmitting}
    >
      <div className="text-sm font-semibold text-gray-800">
        Thông tin máy bay {SIDE_LABEL[side]}
      </div>

      <label className="text-xs text-gray-500">
        Số tốp
        <input
          value={form.id}
          onChange={change("id")}
          className={inputClass}
          placeholder={side === "enemy" ? "401" : "501"}
          disabled={isSubmitting}
          required
        />
      </label>

      <label className="text-xs text-gray-500">
        SL-KL (vd: 0122)
        <input
          value={form.aircraftCode}
          onChange={change("aircraftCode")}
          className={inputClass}
          placeholder="0122"
          disabled={isSubmitting}
        />
      </label>

      <label className="text-xs text-gray-500">
        Độ cao (hm)
        <input
          value={form.altitude}
          onChange={change("altitude")}
          className={inputClass}
          placeholder="005"
          disabled={isSubmitting}
        />
      </label>

      <label className="text-xs text-gray-500">
        Thời gian xuất hiện (HHmm)
        <input
          value={form.appearanceTime}
          onChange={change("appearanceTime")}
          onBlur={() => {
            setForm((prev) => ({
              ...prev,

              appearanceTime: prev.appearanceTime
                ? normalizeTime(prev.appearanceTime)
                : getCurrentTime(),
            }));
          }}
          className={inputClass}
          placeholder="1030"
          inputMode="numeric"
          maxLength={4}
          disabled={isSubmitting}
        />
        <span className="mt-0.5 block text-[10px] text-gray-400">
          Định dạng 24 giờ, ví dụ 0631 = 06:31
        </span>
      </label>

      <div className="mt-1 flex justify-end gap-2">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="
            rounded-md px-3 py-1.5 text-sm text-gray-500
            hover:bg-gray-100
            disabled:cursor-not-allowed disabled:opacity-50
          "
        >
          Quay lại
        </button>

        <button
          type="submit"
          disabled={isSubmitting}
          className="
            flex items-center justify-center gap-2
            rounded-md bg-blue-600 px-3 py-1.5
            text-sm text-white hover:bg-blue-700
            disabled:cursor-not-allowed disabled:opacity-60
          "
        >
          {isSubmitting && (
            <span
              className="
                h-3 w-3 animate-spin rounded-full
                border-2 border-white/40 border-t-white
              "
            />
          )}

          {isSubmitting ? "Đang thêm..." : "Thêm"}
        </button>
      </div>
    </form>
  );
}
