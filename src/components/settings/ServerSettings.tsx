import { useState } from "react";

import {
  Server,
  Network,
  Copy,
  Pencil,
  Save,
  X,
  RefreshCw,
  Check,
} from "lucide-react";

import type { NetworkInterface } from "../../types/electron";

import {
  getServerHost,
  setServerHost,
  getBackendUrl,
  getMapServerUrl,
  isValidIPv4,
  DEFAULT_SERVER_HOST,
} from "../../config/server.config";

const buttonClass = `
  inline-flex h-9 items-center justify-center gap-2
  rounded-md border border-gray-300 bg-white
  px-3 text-sm font-medium text-gray-700
  transition-colors hover:bg-gray-100
  disabled:cursor-not-allowed disabled:opacity-50
`;

export default function ServerSettings() {
  const [currentHost] = useState(getServerHost);
  const [host, setHost] = useState(currentHost);

  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showNetwork, setShowNetwork] = useState(false);

  const [addresses, setAddresses] = useState<NetworkInterface[]>([]);

  const [copiedIp, setCopiedIp] = useState("");
  const [error, setError] = useState("");

  // =========================================
  // LẤY IP MÁY ĐANG CHẠY ELECTRON
  // =========================================

  const handleGetLocalIp = async () => {
    setError("");
    setShowNetwork(true);
    setLoading(true);
    setCopiedIp("");

    try {
      if (!window.flightGridNetwork) {
        throw new Error("Chức năng lấy IP chỉ hỗ trợ trên ứng dụng Electron.");
      }

      const result = await window.flightGridNetwork.getLocalIPv4();

      setAddresses(result);

      if (result.length === 0) {
        setError("Không tìm thấy địa chỉ IPv4.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể lấy địa chỉ IP.",
      );
    } finally {
      setLoading(false);
    }
  };

  // =========================================
  // SAO CHÉP IP
  // =========================================

  const handleCopy = async (ip: string) => {
    try {
      await navigator.clipboard.writeText(ip);
      setCopiedIp(ip);
    } catch {
      setError("Không thể sao chép. Vui lòng bôi đen và sao chép IP.");
    }
  };

  // =========================================
  // LƯU IP MÁY CHỦ
  // =========================================

  const handleSave = () => {
    setError("");

    const value = host.trim();

    if (!isValidIPv4(value)) {
      setError("Địa chỉ IPv4 không hợp lệ.");
      return;
    }

    if (value === currentHost) {
      setEditing(false);
      return;
    }

    const confirmed = window.confirm(
      "Đổi máy chủ sẽ đăng xuất và khởi động lại giao diện. Tiếp tục?",
    );

    if (!confirmed) return;

    try {
      setServerHost(value);

      // Không sử dụng token của máy chủ cũ
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");

      // Khởi tạo lại toàn bộ API và WebSocket
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu cấu hình.");
    }
  };

  const handleCancel = () => {
    setHost(currentHost);
    setEditing(false);
    setError("");
  };

  return (
    <div className="max-w-xl space-y-4">
      {/* TIÊU ĐỀ */}

      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white">
          <Server size={20} className="text-gray-600" />
        </div>

        <div>
          <h2 className="text-base font-semibold text-gray-800">
            Kết nối máy chủ
          </h2>

          <p className="mt-0.5 text-xs text-gray-500">
            Quản lý địa chỉ kết nối trong mạng LAN
          </p>
        </div>
      </div>

      {/* THÔNG TIN MÁY CHỦ */}

      <section className="rounded-lg border border-gray-200 bg-white">
        <header className="border-b border-gray-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-gray-800">
            Máy chủ hiện tại
          </h3>
        </header>

        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-gray-500">Địa chỉ IPv4</p>

              <p className="mt-1 select-text font-mono text-xl font-semibold text-gray-800">
                {currentHost}
              </p>
            </div>

            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                setHost(currentHost);
                setEditing(true);
                setError("");
              }}
            >
              <Pencil size={14} />
              Sửa IP
            </button>
          </div>

          <div className="space-y-2 rounded-md bg-gray-50 p-3 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-gray-500">Backend</span>

              <span className="font-mono text-gray-700">{getBackendUrl()}</span>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-gray-500">Map Server</span>

              <span className="font-mono text-gray-700">
                {getMapServerUrl()}
              </span>
            </div>
          </div>

          {/* FORM SỬA IP */}

          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
              className="space-y-3 border-t border-gray-200 pt-4"
            >
              <div>
                <label
                  htmlFor="server-ip"
                  className="text-xs font-medium text-gray-700"
                >
                  Địa chỉ IP máy chủ mới
                </label>

                <input
                  id="server-ip"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="192.168.1.4"
                  autoComplete="off"
                  spellCheck={false}
                  className="
                    mt-1 h-10 w-full rounded-md
                    border border-gray-300 px-3
                    font-mono text-sm outline-none
                    focus:border-gray-500
                    focus:ring-1 focus:ring-gray-500
                  "
                />
              </div>

              <button
                type="button"
                onClick={() => setHost(DEFAULT_SERVER_HOST)}
                className="text-xs text-gray-500 hover:text-gray-900 hover:underline"
              >
                Sử dụng máy chủ trên máy này (localhost)
              </button>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  className={buttonClass}
                >
                  <X size={14} />
                  Hủy
                </button>

                <button
                  type="submit"
                  className="
                    inline-flex h-9 items-center gap-2
                    rounded-md bg-gray-800 px-4
                    text-sm font-medium text-white
                    hover:bg-gray-700
                  "
                >
                  <Save size={14} />
                  Lưu cấu hình
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* ĐỊA CHỈ IP MÁY NÀY */}

      <section className="rounded-lg border border-gray-200 bg-white">
        <header className="flex items-center justify-between gap-2 border-b border-gray-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-gray-800">
            Thông tin mạng LAN
          </h3>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGetLocalIp()}
            className={buttonClass}
          >
            {loading ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Network size={14} />
            )}

            {loading ? "Đang lấy IP..." : "Lấy IP máy này"}
          </button>
        </header>

        <div className="space-y-3 p-4">
          <p className="text-xs leading-relaxed text-gray-500">
            Nếu máy này đang chạy backend, hãy cung cấp địa chỉ IPv4 mạng LAN
            bên dưới cho các máy khách.
          </p>

          {showNetwork && addresses.length > 0 && (
            <div className="divide-y divide-gray-100 overflow-hidden rounded-md border border-gray-200">
              {addresses.map((item) => (
                <div
                  key={`${item.name}-${item.address}`}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs text-gray-500">
                      {item.name}
                    </p>

                    <p className="mt-0.5 select-text font-mono text-sm font-semibold text-gray-800">
                      {item.address}
                    </p>
                  </div>

                  <button
                    type="button"
                    title="Sao chép IP"
                    onClick={() => void handleCopy(item.address)}
                    className={buttonClass}
                  >
                    {copiedIp === item.address ? (
                      <Check size={14} className="text-green-600" />
                    ) : (
                      <Copy size={14} />
                    )}

                    {copiedIp === item.address ? "Đã sao chép" : "Sao chép"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
}
