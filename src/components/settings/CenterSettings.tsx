import { useEffect, useState } from "react";
import { Crosshair, Save } from "lucide-react";
import { useMapContext } from "../../context/MapContext";
import { DEFAULT_PLACES } from "../MapTiler/map.constants";

const labelClass = "block text-xs font-medium text-gray-700";

const fieldClass = `
  mt-1 h-8 w-full min-w-0 rounded border border-gray-300
  bg-white px-2.5 text-xs text-gray-900 outline-none
  placeholder:text-gray-400
  focus:border-gray-500 focus:ring-1 focus:ring-gray-500
`;

export default function CenterSettings() {
  const { baseCoordinates, setBaseCoordinates } = useMapContext();

  // Hiển thị theo thứ tự Lat, Lng
  const [coordinates, setCoordinates] = useState(
    `${baseCoordinates[1]}, ${baseCoordinates[0]}`,
  );

  const [selectedPlaceId, setSelectedPlaceId] = useState("");
  const [error, setError] = useState("");

  // Đồng bộ tọa độ khi Context thay đổi
  useEffect(() => {
    setCoordinates(`${baseCoordinates[1]}, ${baseCoordinates[0]}`);

    const matchedPlace = DEFAULT_PLACES.find(
      (place) =>
        place.lat === baseCoordinates[1] && place.lng === baseCoordinates[0],
    );

    setSelectedPlaceId(matchedPlace?.id ?? "");
  }, [baseCoordinates]);

  // Chọn địa điểm có sẵn
  const handleSelectPlace = (placeId: string) => {
    setSelectedPlaceId(placeId);
    setError("");

    if (!placeId) return;

    const place = DEFAULT_PLACES.find((p) => p.id === placeId);

    if (!place) return;

    setCoordinates(`${place.lat}, ${place.lng}`);
  };

  // Nhập tọa độ thủ công
  const handleChangeCoordinates = (value: string) => {
    setCoordinates(value);
    setSelectedPlaceId("");
    setError("");
  };

  // Lưu tọa độ
  const handleSave = () => {
    const values = coordinates.split(",").map((value) => value.trim());

    if (values.length !== 2 || values.some((value) => value === "")) {
      setError("Định dạng không hợp lệ. Ví dụ: 21.123456, 106.123456");
      return;
    }

    const [lat, lng] = values.map(Number);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError("Vui lòng nhập tọa độ hợp lệ.");
      return;
    }

    if (lat < -90 || lat > 90) {
      setError("Vĩ độ phải nằm trong khoảng -90 đến 90.");
      return;
    }

    if (lng < -180 || lng > 180) {
      setError("Kinh độ phải nằm trong khoảng -180 đến 180.");
      return;
    }

    // MapLibre sử dụng thứ tự [lng, lat]
    setBaseCoordinates([lng, lat]);
    setError("");
  };

  return (
    <section className="w-full max-w-[420px] overflow-hidden rounded-md border border-gray-200 bg-white">
      {/* Header */}
      <header className="flex items-center gap-2 border-b border-gray-200 px-3 py-2.5">
        <Crosshair size={16} className="text-gray-600" />

        <h3 className="text-sm font-semibold text-gray-800">
          Thiết lập tâm tọa độ
        </h3>
      </header>

      {/* Nội dung */}
      <div className="space-y-3 p-3">
        {/* Chọn địa điểm */}
        <div>
          <label htmlFor="center-place" className={labelClass}>
            Địa điểm có sẵn
          </label>

          <select
            id="center-place"
            value={selectedPlaceId}
            onChange={(e) => handleSelectPlace(e.target.value)}
            className={fieldClass}
          >
            <option value="">-- Chọn địa điểm --</option>

            {DEFAULT_PLACES.map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
              </option>
            ))}
          </select>
        </div>

        {/* Nhập tọa độ */}
        <div>
          <label htmlFor="center-coordinates" className={labelClass}>
            Tọa độ (lat, lng)
          </label>

          <input
            id="center-coordinates"
            type="text"
            value={coordinates}
            onChange={(e) => handleChangeCoordinates(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
            }}
            placeholder="21.123456, 106.123456"
            className={`${fieldClass} font-mono`}
          />

          <p className="mt-1 text-xs text-gray-400">
            Định dạng: Vĩ độ, Kinh độ
          </p>
        </div>

        {/* Thông báo lỗi */}
        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}
      </div>

      {/* Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 bg-gray-50 px-3 py-2.5">
        {/* Tọa độ hiện tại */}
        <div className="min-w-0">
          <p className="text-xs text-gray-500">Tọa độ hiện tại</p>

          <p className="mt-0.5 break-all font-mono text-xs font-medium text-gray-700">
            {baseCoordinates[1]}, {baseCoordinates[0]}
          </p>
        </div>

        {/* Nút lưu */}
        <button
          type="button"
          onClick={handleSave}
          className="
            flex h-8 shrink-0 items-center justify-center gap-1.5
            rounded bg-gray-800 px-3 text-xs font-medium
            text-white hover:bg-gray-700
            focus:outline-none focus-visible:ring-1
            focus-visible:ring-gray-500
          "
        >
          <Save size={14} />
          Lưu tọa độ
        </button>
      </footer>
    </section>
  );
}
