import { useState } from "react";
import { MapPin, Trash2, Plus, Pencil, Save, X } from "lucide-react";

import type {
  Place,
  CreatePlaceRequest,
} from "../../features/places/place.types";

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

const actionClass = `
  flex h-7 w-7 shrink-0 items-center justify-center
  rounded text-gray-500
  hover:bg-gray-200 hover:text-gray-900
  disabled:cursor-not-allowed disabled:opacity-40
  ${focusRing}
`;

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
  const [locationName, setLocationName] = useState("");
  const [commander, setCommander] = useState("");
  const [coords, setCoords] = useState("");
  const [phone, setPhone] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  // null: thêm mới
  // string: chỉnh sửa địa điểm có id tương ứng
  const [editingId, setEditingId] = useState<string | null>(null);

  const isEditing = editingId !== null;

  const { places, addPlace, updatePlace, removePlace } = usePlaceContext();

  // ==================== RESET FORM ====================

  const resetForm = () => {
    setName("");
    setLocationName("");
    setCommander("");
    setCoords("");
    setPhone("");
    setEditingId(null);
    setError("");
    setNotice("");
  };

  // ==================== EDIT ====================

  const handleEdit = (place: Place) => {
    if (saving) return;

    setEditingId(place.id);

    setName(place.name ?? "");
    setLocationName(place.locationName ?? "");
    setCommander(place.commander ?? "");
    setPhone(place.phone ?? "");

    setCoords(`${place.lat}, ${place.lng}`);

    setError("");
    setNotice("");
  };

  // ==================== ADD / UPDATE ====================

  const handleSubmit = async () => {
    if (saving) return;

    setError("");
    setNotice("");

    const parsed = parseCoords(coords);

    if (!name.trim()) {
      setError("Chưa nhập tên hiển thị");
      return;
    }

    if (!locationName.trim()) {
      setError("Chưa nhập tên vị trí");
      return;
    }

    if (!parsed) {
      setError("Tọa độ sai, nhập dạng: 21.363411, 106.265561");
      return;
    }

    const data: CreatePlaceRequest = {
      name: name.trim(),
      locationName: locationName.trim(),
      commander: commander.trim(),
      phone: phone.trim(),
      ...parsed,
    };

    setSaving(true);

    try {
      if (editingId !== null) {
        // Cập nhật, giữ nguyên ID
        await updatePlace(editingId, data);

        resetForm();
        setNotice("Cập nhật địa điểm thành công!");
      } else {
        // Tạo mới
        await addPlace(data);

        resetForm();
        setNotice("Thêm địa điểm thành công!");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu địa điểm");
    } finally {
      setSaving(false);
    }
  };

  // ==================== DELETE ====================

  const handleDelete = async (place: Place) => {
    if (saving) return;

    if (!window.confirm(`Xóa địa điểm "${place.name}"?`)) {
      return;
    }

    setError("");
    setNotice("");
    setSaving(true);

    try {
      await removePlace(place.id);

      // Nếu đang sửa địa điểm vừa xóa thì reset form
      if (editingId === place.id) {
        resetForm();
      }

      setNotice("Đã xóa địa điểm!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xóa địa điểm");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid w-full max-w-6xl gap-3 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start">
      {/* ==========================================
          FORM THÊM / CHỈNH SỬA ĐỊA ĐIỂM
      ========================================== */}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        className="rounded-md border border-gray-200 bg-white"
      >
        <header className="flex items-center justify-between gap-2 border-b border-gray-200 px-3 py-2.5">
          <h3 className="text-sm font-semibold text-gray-800">
            {isEditing ? "Chỉnh sửa địa điểm" : "Thêm địa điểm"}
          </h3>

          {isEditing && (
            <button
              type="button"
              disabled={saving}
              onClick={resetForm}
              title="Hủy chỉnh sửa"
              className={actionClass}
            >
              <X size={15} />
            </button>
          )}
        </header>

        <fieldset disabled={saving} className="space-y-3 p-3">
          {/* Tên hiển thị */}
          <div>
            <label htmlFor="place-name" className={labelClass}>
              Tên hiển thị
            </label>

            <input
              id="place-name"
              placeholder="Nhập tên viết tắt"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
            />
          </div>

          {/* Tên địa điểm đầy đủ */}
          <div>
            <label htmlFor="place-location-name" className={labelClass}>
              Vị trí
            </label>

            <input
              id="place-location-name"
              placeholder="Vị trí"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className={fieldClass}
            />
          </div>

          {/* Người chỉ huy */}
          <div>
            <label htmlFor="place-commander" className={labelClass}>
              Người chỉ huy
            </label>

            <input
              id="place-commander"
              placeholder="Nhập họ và tên"
              value={commander}
              onChange={(e) => setCommander(e.target.value)}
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

          {/* Thông báo thành công */}
          {notice && (
            <p role="status" className="text-xs text-green-600">
              {notice}
            </p>
          )}

          {/* Nút thêm / cập nhật */}
          <button
            type="submit"
            disabled={saving}
            className={`
              flex h-8 w-full items-center justify-center gap-1.5
              rounded bg-gray-800 px-3 text-xs font-medium
              text-white hover:bg-gray-700
              disabled:cursor-not-allowed disabled:opacity-50
              ${focusRing}
            `}
          >
            {isEditing ? <Save size={14} /> : <Plus size={14} />}

            {saving
              ? "Đang lưu..."
              : isEditing
                ? "Lưu cập nhật"
                : "Thêm địa điểm"}
          </button>

          {/* Hủy chỉnh sửa */}
          {isEditing && (
            <button
              type="button"
              disabled={saving}
              onClick={resetForm}
              className={`
                flex h-8 w-full items-center justify-center gap-1.5
                rounded border border-gray-300 bg-white
                text-xs text-gray-600 hover:bg-gray-50
                ${focusRing}
              `}
            >
              <X size={14} />
              Hủy chỉnh sửa
            </button>
          )}
        </fieldset>
      </form>

      {/* ==========================================
          DANH SÁCH ĐỊA ĐIỂM
      ========================================== */}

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
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full whitespace-nowrap text-left text-xs">
              <thead className="sticky top-0 z-10 bg-gray-50 text-gray-500">
                <tr className="border-b border-gray-200">
                  <th className="w-10 px-3 py-2 font-medium">STT</th>

                  <th className="px-3 py-2 font-medium">Tên hiển thị</th>

                  <th className="px-3 py-2 font-medium">Vị trí</th>

                  <th className="px-3 py-2 font-medium">Người chỉ huy</th>

                  <th className="px-3 py-2 font-medium">Tọa độ</th>

                  <th className="px-3 py-2 font-medium">SĐT</th>

                  <th className="px-3 py-2 text-center font-medium">
                    Thao tác
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {places.map((loc, index) => (
                  <tr
                    key={loc.id}
                    className={`text-gray-700 ${
                      editingId === loc.id ? "bg-blue-50" : "hover:bg-gray-50"
                    }`}
                  >
                    {/* STT */}
                    <td className="px-3 py-2 text-gray-400">{index + 1}</td>

                    {/* Tên hiển thị */}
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

                    {/* Tên địa điểm */}
                    <td
                      className="min-w-[180px] max-w-[250px] whitespace-normal break-words px-3 py-2 leading-relaxed"
                      title={loc.locationName}
                    >
                      {loc.locationName || "—"}
                    </td>

                    {/* Người chỉ huy */}
                    <td
                      className="max-w-[140px] truncate px-3 py-2"
                      title={loc.commander}
                    >
                      {loc.commander || "—"}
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
                          className={actionClass}
                        >
                          <MapPin size={15} />
                        </button>

                        {/* Chỉnh sửa */}
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleEdit(loc)}
                          title="Chỉnh sửa địa điểm"
                          aria-label={`Chỉnh sửa ${loc.name}`}
                          className={`${actionClass} ${
                            editingId === loc.id
                              ? "bg-blue-100 text-blue-700"
                              : ""
                          }`}
                        >
                          <Pencil size={15} />
                        </button>

                        {/* Xóa địa điểm */}
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete(loc)}
                          title="Xóa địa điểm"
                          aria-label={`Xóa ${loc.name}`}
                          className={`
                            ${actionClass}
                            hover:bg-red-50 hover:text-red-600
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
