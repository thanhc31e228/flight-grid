import { useRef, useState, type FormEvent } from "react";

import { MapPin, Plus, Trash2, Loader2, Phone } from "lucide-react";

import type {
  Place,
  CreatePlaceRequest,
} from "../../features/places/place.types";

interface Props {
  locations: Place[];

  onAdd: (data: CreatePlaceRequest) => Promise<Place>;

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

export function LocationPanel({ locations, onAdd, onRemove, onFocus }: Props) {
  const [name, setName] = useState("");
  const [coords, setCoords] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  const [isAdding, setIsAdding] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const pendingRef = useRef(false);

  // ==================== ADD ====================

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (pendingRef.current) return;

    setError("");

    if (!name.trim()) {
      setError("Chưa nhập tên địa điểm");
      return;
    }

    const parsed = parseCoords(coords);

    if (!parsed) {
      setError("Tọa độ sai, nhập dạng: 21.363411, 106.265561");

      return;
    }

    pendingRef.current = true;
    setIsAdding(true);

    try {
      await onAdd({
        name: name.trim(),
        phone: phone.trim(),
        ...parsed,
      });

      // Chỉ reset khi backend lưu thành công
      setName("");
      setCoords("");
      setPhone("");
      setError("");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể thêm địa điểm",
      );
    } finally {
      pendingRef.current = false;
      setIsAdding(false);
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

    try {
      await onRemove(place.id);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể xóa địa điểm",
      );
    } finally {
      pendingRef.current = false;
      setDeletingId(null);
    }
  };

  const isBusy = isAdding || deletingId !== null;

  const inputClass = `
    h-9 w-full rounded-md border border-gray-300
    bg-white px-3 text-sm text-gray-700
    outline-none transition-colors
    focus:border-blue-500
    focus:ring-1 focus:ring-blue-500
    disabled:bg-gray-100
  `;

  return (
    <div className="flex min-h-0 w-full flex-col gap-3 rounded-md bg-white p-3">
      {/* HEADER */}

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

      {/* FORM */}

      <form onSubmit={handleAdd} className="flex flex-col gap-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Tên địa điểm
          </label>

          <input
            className={inputClass}
            placeholder="Nhập tên địa điểm"
            value={name}
            maxLength={255}
            disabled={isBusy}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Tọa độ (lat, lng)
          </label>

          <input
            className={inputClass}
            placeholder="21.363411, 106.265561"
            value={coords}
            disabled={isBusy}
            onChange={(e) => setCoords(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Số điện thoại
          </label>

          <input
            type="tel"
            className={inputClass}
            placeholder="Nhập số điện thoại"
            value={phone}
            maxLength={30}
            disabled={isBusy}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-2 py-2 text-xs text-red-600"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="
            mt-1 flex h-9 items-center justify-center gap-2
            rounded-md bg-blue-600 px-3 text-sm
            font-medium text-white hover:bg-blue-700
            disabled:cursor-not-allowed disabled:opacity-50
          "
        >
          {isAdding ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Plus size={15} />
          )}

          {isAdding ? "Đang thêm..." : "Thêm địa điểm"}
        </button>
      </form>

      {/* LIST */}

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

          {locations.map((loc) => (
            <div
              key={loc.id}
              className="
                mb-1 flex items-center gap-2 rounded-md
                border border-gray-200 p-2
                transition-colors hover:bg-slate-50
              "
            >
              <MapPin size={16} className="shrink-0 text-blue-600" />

              <button
                type="button"
                onClick={() => onFocus(loc)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-sm font-medium text-gray-800">
                  {loc.name}
                </div>

                <div className="text-[11px] text-gray-500">
                  {loc.lat.toFixed(6)}, {loc.lng.toFixed(6)}
                </div>

                {loc.phone && (
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-gray-500">
                    <Phone size={11} />

                    {loc.phone}
                  </div>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRemove(loc)}
                title={`Xóa ${loc.name}`}
                aria-label={`Xóa ${loc.name}`}
                className="
                  flex h-7 w-7 shrink-0 items-center
                  justify-center rounded text-gray-400
                  hover:bg-red-50 hover:text-red-600
                  disabled:opacity-50
                "
              >
                {deletingId === loc.id ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
