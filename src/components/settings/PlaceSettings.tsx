import { useState } from "react";
import { MapPin, Trash2, Plus } from "lucide-react";
import { Place } from "../../features/places/place.types";
import { usePlaceContext } from "../../context/PlaceContext";

const labelClass = "block text-xs font-medium text-gray-700";

const fieldClass = `
  mt-1 h-8 w-full min-w-0 rounded border border-gray-300
  bg-white px-2.5 text-xs text-gray-900 outline-none
  placeholder:text-gray-400
  focus:border-gray-500 focus:ring-1 focus:ring-gray-500
`;

const focusRing =
  "focus:outline-none focus-visible:ring-1 focus-visible:ring-gray-500";

// "21.363411, 106.265561" -> { lat, lng }
function parseCoords(input: string) {
  const parts = input.split(/[,;\s]+/).filter(Boolean);

  if (parts.length !== 2) return null;

  const [lat, lng] = parts.map(Number);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }

  return { lat, lng };
}

type Props = {
  onFocus: (loc: Place) => void;
};

export default function PlaceSettings({ onFocus }: Props) {
  const [name, setName] = useState("");
  const [coords, setCoords] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  const { places, addPlace, removePlace } = usePlaceContext();

  const handleAdd = () => {
    const parsed = parseCoords(coords);

    if (!name.trim()) {
      setError("Chưa nhập tên địa điểm");
      return;
    }

    if (!parsed) {
      setError("Tọa độ sai, nhập dạng: 21.363411, 106.265561");
      return;
    }

    addPlace({
      id: name.trim(),
      name: name.trim(),
      phone: phone.trim(),
      ...parsed,
    });

    setName("");
    setCoords("");
    setPhone("");
    setError("");
  };

  return (
    <div className="grid w-full max-w-5xl gap-3 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
      {/* Form thêm địa điểm */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAdd();
        }}
        className="rounded-md border border-gray-200 bg-white"
      >
        <header className="border-b border-gray-200 px-3 py-2.5">
          <h3 className="text-sm font-semibold text-gray-800">Thêm địa điểm</h3>
        </header>

        <div className="space-y-3 p-3">
          {/* Tên địa điểm */}
          <div>
            <label htmlFor="place-name" className={labelClass}>
              Tên địa điểm
            </label>

            <input
              id="place-name"
              placeholder="VD: BCHQS"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
            />
          </div>

          {/* Tọa độ */}
          <div>
            <label htmlFor="place-coords" className={labelClass}>
              Tọa độ (lat, lng)
            </label>

            <input
              id="place-coords"
              placeholder="21.363411, 106.265561"
              value={coords}
              onChange={(e) => setCoords(e.target.value)}
              className={`${fieldClass} font-mono`}
            />
          </div>

          {/* Số điện thoại */}
          <div>
            <label htmlFor="place-phone" className={labelClass}>
              Số điện thoại
            </label>

            <input
              id="place-phone"
              type="tel"
              placeholder="Nhập số điện thoại"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={fieldClass}
            />
          </div>

          {/* Thông báo lỗi */}
          {error && (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          )}

          {/* Nút thêm */}
          <button
            type="submit"
            className={`
              flex h-8 w-full items-center justify-center gap-1.5
              rounded bg-gray-800 px-3 text-xs font-medium
              text-white hover:bg-gray-700 ${focusRing}
            `}
          >
            <Plus size={14} />
            Thêm địa điểm
          </button>
        </div>
      </form>

      {/* Danh sách địa điểm */}
      <section className="min-w-0 overflow-hidden rounded-md border border-gray-200 bg-white">
        <header className="flex items-center justify-between gap-2 border-b border-gray-200 px-3 py-2.5">
          <h3 className="text-sm font-semibold text-gray-800">
            Danh sách địa điểm
          </h3>

          <span className="shrink-0 text-xs text-gray-500">
            {places.length} địa điểm
          </span>
        </header>

        {places.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8">
            <MapPin size={20} className="text-gray-400" />

            <p className="text-xs text-gray-500">Chưa có địa điểm nào</p>
          </div>
        ) : (
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full whitespace-nowrap text-left text-xs">
              {/* Tiêu đề bảng */}
              <thead className="sticky top-0 z-10 bg-gray-50 text-gray-500">
                <tr className="border-b border-gray-200">
                  <th className="w-10 px-3 py-2 font-medium">STT</th>

                  <th className="px-3 py-2 font-medium">Tên địa điểm</th>

                  <th className="px-3 py-2 font-medium">Tọa độ</th>

                  <th className="px-3 py-2 font-medium">SĐT</th>

                  <th className="px-3 py-2 text-center font-medium">
                    Thao tác
                  </th>
                </tr>
              </thead>

              {/* Nội dung bảng */}
              <tbody className="divide-y divide-gray-100">
                {places.map((loc, index) => (
                  <tr key={loc.id} className="text-gray-700 hover:bg-gray-50">
                    {/* STT */}
                    <td className="px-3 py-2 text-gray-400">{index + 1}</td>

                    {/* Tên địa điểm */}
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => onFocus(loc)}
                        className={`font-medium text-gray-800 hover:underline ${focusRing}`}
                        title={loc.name}
                      >
                        {loc.name}
                      </button>
                    </td>

                    {/* Tọa độ */}
                    <td className="px-3 py-2 font-mono tabular-nums">
                      <div>{loc.lat},</div>
                      <div>{loc.lng}</div>
                    </td>

                    {/* Số điện thoại */}
                    <td className="px-3 py-2">{loc.phone || "—"}</td>

                    {/* Thao tác */}
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1">
                        {/* Di chuyển đến địa điểm */}
                        <button
                          type="button"
                          onClick={() => onFocus(loc)}
                          title="Di chuyển đến địa điểm"
                          aria-label={`Di chuyển đến ${loc.name}`}
                          className={`
                            flex h-7 w-7 items-center justify-center
                            rounded text-gray-500
                            hover:bg-gray-200 hover:text-gray-900
                            ${focusRing}
                          `}
                        >
                          <MapPin size={15} />
                        </button>

                        {/* Xóa địa điểm */}
                        <button
                          type="button"
                          onClick={() => removePlace(loc.id)}
                          title="Xóa địa điểm"
                          aria-label={`Xóa ${loc.name}`}
                          className={`
                            flex h-7 w-7 items-center justify-center
                            rounded text-gray-500
                            hover:bg-red-50 hover:text-red-600
                            ${focusRing}
                          `}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
