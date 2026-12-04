import { useRef, useState, type FormEvent } from "react";

import {
  MapPin,
  Plus,
  Trash2,
  Loader2,
  Phone,
  Pencil,
  Save,
  X,
  User,
} from "lucide-react";

import type {
  Place,
  CreatePlaceRequest,
  UpdatePlaceRequest,
} from "../../features/places/place.types";

interface Props {
  locations: Place[];

  onAdd: (data: CreatePlaceRequest) => Promise<Place>;

  onUpdate: (id: string, data: UpdatePlaceRequest) => Promise<Place>;

  onRemove: (id: string) => Promise<void>;

  onFocus: (loc: Place) => void;
}

function parseCoords(input: string) {
  const parts = input
    .trim()
    .split(/[,;\s]+/)
    .filter(Boolean);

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

const inputClass = `
  h-9 w-full rounded-md border border-gray-300
  bg-white px-3 text-sm text-gray-700
  outline-none transition-colors
  focus:border-blue-500
  focus:ring-1 focus:ring-blue-500
  disabled:bg-gray-100
`;

const labelClass = "mb-1 block text-xs font-medium text-gray-600";

const actionClass = `
  flex h-7 w-7 shrink-0 items-center
  justify-center rounded text-gray-400
  disabled:cursor-not-allowed disabled:opacity-50
`;

export function LocationPanel({
  locations,
  onAdd,
  onUpdate,
  onRemove,
  onFocus,
}: Props) {
  const [name, setName] = useState("");
  const [locationName, setLocationName] = useState("");
  const [commander, setCommander] = useState("");
  const [coords, setCoords] = useState("");
  const [phone, setPhone] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // ID địa điểm đang chỉnh sửa
  const [editingId, setEditingId] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const pendingRef = useRef(false);

  const isEditing = editingId !== null;

  const isBusy = isSaving || deletingId !== null;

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
    if (pendingRef.current) return;

    // Giữ nguyên ID
    setEditingId(place.id);

    // Đưa dữ liệu hiện tại vào form
    setName(place.name ?? "");
    setLocationName(place.locationName ?? "");
    setCommander(place.commander ?? "");
    setPhone(place.phone ?? "");

    setCoords(`${place.lat}, ${place.lng}`);

    setError("");
    setNotice("");
  };

  // ==================== ADD / UPDATE ====================

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (pendingRef.current) return;

    setError("");
    setNotice("");

    if (!name.trim()) {
      setError("Chưa nhập tên hiển thị");
      return;
    }

    if (!locationName.trim()) {
      setError("Chưa nhập tên địa điểm");
      return;
    }

    const parsed = parseCoords(coords);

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

    pendingRef.current = true;
    setIsSaving(true);

    try {
      if (editingId !== null) {
        // ==================== UPDATE ====================

        await onUpdate(editingId, data);

        resetForm();

        setNotice("Cập nhật địa điểm thành công");
      } else {
        // ==================== ADD ====================

        await onAdd(data);

        resetForm();

        setNotice("Thêm địa điểm thành công");
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : isEditing
            ? "Không thể cập nhật địa điểm"
            : "Không thể thêm địa điểm",
      );
    } finally {
      pendingRef.current = false;
      setIsSaving(false);
    }
  };

  // ==================== DELETE ====================

  const handleRemove = async (place: Place) => {
    if (pendingRef.current) return;

    const confirmed = window.confirm(
      `Bạn có muốn xóa địa điểm "${place.name}" không?`,
    );

    if (!confirmed) return;

    pendingRef.current = true;

    setDeletingId(place.id);
    setError("");
    setNotice("");

    try {
      await onRemove(place.id);

      // Nếu đang sửa địa điểm vừa xóa
      if (editingId === place.id) {
        resetForm();
      }

      setNotice("Xóa địa điểm thành công");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể xóa địa điểm",
      );
    } finally {
      pendingRef.current = false;
      setDeletingId(null);
    }
  };

  return (
    <div className="flex min-h-0 w-full flex-col gap-3 rounded-md bg-white p-3">
      {/* ==================== HEADER ==================== */}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MapPin size={17} className="text-slate-600" />

          <h3 className="text-sm font-semibold text-gray-800">
            Quản lý địa điểm
          </h3>
        </div>

        <span className="text-xs text-gray-500">
          {locations.length} địa điểm
        </span>
      </div>

      {/* ==================== FORM ==================== */}

      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        {/* Trạng thái thêm / chỉnh sửa */}

        {isEditing && (
          <div className="flex items-center justify-between rounded-md border border-blue-200 bg-blue-50 px-2.5 py-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-blue-700">
              <Pencil size={13} />
              Đang chỉnh sửa:{" "}
              {locations.find((loc) => loc.id === editingId)?.name ?? name}
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={resetForm}
              title="Hủy chỉnh sửa"
              aria-label="Hủy chỉnh sửa"
              className="rounded p-0.5 text-blue-600 hover:bg-blue-100 disabled:opacity-50"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Tên hiển thị */}

        <div>
          <label htmlFor="location-panel-name" className={labelClass}>
            Tên hiển thị
          </label>

          <input
            id="location-panel-name"
            className={inputClass}
            placeholder="Nhập tên viết tắt"
            value={name}
            maxLength={255}
            disabled={isBusy}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {/* Tên địa điểm đầy đủ */}

        <div>
          <label htmlFor="location-panel-location-name" className={labelClass}>
            Tên địa điểm
          </label>

          <input
            id="location-panel-location-name"
            className={inputClass}
            placeholder="Nhập tên địa điểm đầy đủ"
            value={locationName}
            maxLength={255}
            disabled={isBusy}
            onChange={(e) => setLocationName(e.target.value)}
          />
        </div>

        {/* Người chỉ huy */}

        <div>
          <label htmlFor="location-panel-commander" className={labelClass}>
            Người chỉ huy
          </label>

          <input
            id="location-panel-commander"
            className={inputClass}
            placeholder="Nhập họ và tên"
            value={commander}
            maxLength={255}
            disabled={isBusy}
            onChange={(e) => setCommander(e.target.value)}
          />
        </div>

        {/* Tọa độ */}

        <div>
          <label htmlFor="location-panel-coords" className={labelClass}>
            Tọa độ (lat, lng)
          </label>

          <input
            id="location-panel-coords"
            className={`${inputClass} font-mono`}
            placeholder="21.363411, 106.265561"
            value={coords}
            disabled={isBusy}
            onChange={(e) => setCoords(e.target.value)}
          />
        </div>

        {/* Số điện thoại */}

        <div>
          <label htmlFor="location-panel-phone" className={labelClass}>
            Số điện thoại
          </label>

          <input
            id="location-panel-phone"
            type="tel"
            className={inputClass}
            placeholder="Nhập số điện thoại"
            value={phone}
            maxLength={30}
            disabled={isBusy}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        {/* Thông báo lỗi */}

        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-2 py-2 text-xs text-red-600"
          >
            {error}
          </div>
        )}

        {/* Thông báo thành công */}

        {notice && (
          <div
            role="status"
            className="rounded-md border border-green-200 bg-green-50 px-2 py-2 text-xs text-green-700"
          >
            {notice}
          </div>
        )}

        {/* ==================== BUTTONS ==================== */}

        <div className="mt-1 flex items-center gap-2">
          <button
            type="submit"
            disabled={isBusy}
            className="
              flex h-9 flex-1 items-center justify-center gap-2
              rounded-md bg-blue-600 px-3 text-sm
              font-medium text-white hover:bg-blue-700
              disabled:cursor-not-allowed disabled:opacity-50
            "
          >
            {isSaving ? (
              <Loader2 size={15} className="animate-spin" />
            ) : isEditing ? (
              <Save size={15} />
            ) : (
              <Plus size={15} />
            )}

            {isSaving
              ? "Đang lưu..."
              : isEditing
                ? "Lưu cập nhật"
                : "Thêm địa điểm"}
          </button>

          {isEditing && (
            <button
              type="button"
              disabled={isBusy}
              onClick={resetForm}
              className="
                flex h-9 items-center justify-center gap-1
                rounded-md border border-gray-300
                px-3 text-sm text-gray-600
                hover:bg-gray-50 disabled:opacity-50
              "
            >
              <X size={14} />
              Hủy
            </button>
          )}
        </div>
      </form>

      {/* ==================== LIST ==================== */}

      <div className="border-t border-gray-200 pt-2">
        <h4 className="mb-2 text-xs font-semibold text-gray-600">
          Danh sách địa điểm
        </h4>

        <div className="custom-scrollbar max-h-[350px] overflow-y-auto">
          {locations.length === 0 && (
            <div className="py-5 text-center text-xs text-gray-400">
              Chưa có địa điểm nào
            </div>
          )}

          {locations.map((loc) => {
            const isSelected = editingId === loc.id;

            return (
              <div
                key={loc.id}
                className={`
                  mb-1 flex items-start gap-2 rounded-md
                  border p-2 transition-colors
                  ${
                    isSelected
                      ? "border-blue-300 bg-blue-50"
                      : "border-gray-200 hover:bg-slate-50"
                  }
                `}
              >
                <MapPin size={16} className="mt-0.5 shrink-0 text-blue-600" />

                {/* Thông tin địa điểm */}

                <button
                  type="button"
                  onClick={() => onFocus(loc)}
                  className="min-w-0 flex-1 text-left"
                >
                  {/* Tên hiển thị */}

                  <div className="truncate text-sm font-medium text-gray-800">
                    {loc.name}
                  </div>

                  {/* Tên địa điểm đầy đủ */}

                  {loc.locationName && (
                    <div
                      className="mt-0.5 break-words text-xs text-gray-600"
                      title={loc.locationName}
                    >
                      {loc.locationName}
                    </div>
                  )}

                  {/* Tọa độ */}

                  <div className="mt-0.5 font-mono text-[11px] text-gray-500">
                    {loc.lat.toFixed(6)}, {loc.lng.toFixed(6)}
                  </div>

                  {/* Người chỉ huy */}

                  {loc.commander && (
                    <div className="mt-1 flex items-center gap-1 text-[11px] text-gray-500">
                      <User size={11} className="shrink-0" />

                      <span className="break-words">{loc.commander}</span>
                    </div>
                  )}

                  {/* Số điện thoại */}

                  {loc.phone && (
                    <div className="mt-1 flex items-center gap-1 text-[11px] text-gray-500">
                      <Phone size={11} className="shrink-0" />

                      {loc.phone}
                    </div>
                  )}
                </button>

                {/* ==================== ACTIONS ==================== */}

                <div className="flex shrink-0 items-center gap-0.5">
                  {/* Chỉnh sửa */}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleEdit(loc)}
                    title={`Chỉnh sửa ${loc.name}`}
                    aria-label={`Chỉnh sửa ${loc.name}`}
                    className={`
                      ${actionClass}
                      hover:bg-blue-100 hover:text-blue-600
                      ${isSelected ? "bg-blue-100 text-blue-600" : ""}
                    `}
                  >
                    <Pencil size={14} />
                  </button>

                  {/* Xóa */}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleRemove(loc)}
                    title={`Xóa ${loc.name}`}
                    aria-label={`Xóa ${loc.name}`}
                    className={`
                      ${actionClass}
                      hover:bg-red-50 hover:text-red-600
                    `}
                  >
                    {deletingId === loc.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Trash2 size={14} />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
