import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";

import { authService } from "../../services/auth/auth.service";
import { useUser } from "../../context/UserContext";

type Notification = {
  type: "success" | "error";
  message: string;
};

export default function LoginPage() {
  const navigate = useNavigate();
  const { refreshUser } = useUser();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const [notification, setNotification] = useState<Notification | null>(null);

  // ========================================
  // TỰ ĐỘNG ĐÓNG THÔNG BÁO
  // ========================================

  useEffect(() => {
    if (!notification) return;

    const timeout = window.setTimeout(
      () => setNotification(null),
      notification.type === "success" ? 3000 : 5000,
    );

    return () => window.clearTimeout(timeout);
  }, [notification]);

  // ========================================
  // CHUYỂN TRANG SAU KHI ĐĂNG NHẬP
  // ========================================

  useEffect(() => {
    if (!success) return;

    const timeout = window.setTimeout(() => {
      navigate("/", { replace: true });
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [success, navigate]);

  // ========================================
  // XỬ LÝ ĐĂNG NHẬP
  // ========================================

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (loading || success) return;

    setNotification(null);

    if (!username.trim()) {
      setNotification({
        type: "error",
        message: "Vui lòng nhập tên đăng nhập",
      });

      return;
    }

    if (!password) {
      setNotification({
        type: "error",
        message: "Vui lòng nhập mật khẩu",
      });

      return;
    }

    setLoading(true);

    try {
      const response = await authService.login({
        username: username.trim(),
        password,
      });

      // Lưu token vào localStorage
      localStorage.setItem("accessToken", response.data.accessToken);

      localStorage.setItem("refreshToken", response.data.refreshToken);

      // Cập nhật thông tin người dùng
      refreshUser();

      // Thông báo thành công
      setNotification({
        type: "success",
        message: "Đăng nhập thành công!",
      });

      setSuccess(true);
    } catch (error) {
      setNotification({
        type: "error",
        message: error instanceof Error ? error.message : "Đăng nhập thất bại",
      });
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // GIAO DIỆN
  // ========================================

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <div className="w-full max-w-sm bg-white rounded-lg shadow-md p-6">
        <h1 className="text-2xl font-bold text-center mb-2">Đăng nhập</h1>

        <p className="text-sm text-gray-500 text-center mb-6">
          Hệ thống quản lý đường bay
        </p>

        <form onSubmit={handleLogin} className="space-y-4">
          {/* Username */}
          <div>
            <label
              htmlFor="username"
              className="block text-sm font-medium mb-1"
            >
              Tên đăng nhập
            </label>

            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nhập tên đăng nhập"
              autoComplete="username"
              required
              disabled={loading || success}
              className="w-full border border-gray-300 rounded-md px-3 py-2 outline-none focus:border-blue-500 disabled:bg-gray-100"
            />
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium mb-1"
            >
              Mật khẩu
            </label>

            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
              autoComplete="current-password"
              required
              disabled={loading || success}
              className="w-full border border-gray-300 rounded-md px-3 py-2 outline-none focus:border-blue-500 disabled:bg-gray-100"
            />
          </div>

          {/* Button */}
          <button
            type="submit"
            disabled={loading || success}
            className={`w-full text-white py-2 rounded-md font-medium transition-colors disabled:cursor-not-allowed ${
              success
                ? "bg-green-600"
                : "bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            }`}
          >
            {success
              ? "Đăng nhập thành công"
              : loading
                ? "Đang đăng nhập..."
                : "Đăng nhập"}
          </button>
        </form>
      </div>

      {/* ========================================
          TOAST NOTIFICATION
      ======================================== */}

      {notification &&
        createPortal(
          <div
            role={notification.type === "error" ? "alert" : "status"}
            className={`fixed top-4 right-4 z-[9999] flex items-start gap-3 w-80 max-w-[calc(100vw-2rem)] rounded-lg border bg-white p-4 shadow-lg ${
              notification.type === "success"
                ? "border-green-200"
                : "border-red-200"
            }`}
          >
            {/* Icon */}
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                notification.type === "success"
                  ? "bg-green-100 text-green-600"
                  : "bg-red-100 text-red-600"
              }`}
            >
              {notification.type === "success" ? (
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m5 12 4 4L19 6" />
                </svg>
              ) : (
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v4" />
                  <path d="M12 16h.01" />
                </svg>
              )}
            </div>

            {/* Nội dung thông báo */}
            <div className="min-w-0 flex-1">
              <p
                className={`text-sm font-semibold ${
                  notification.type === "success"
                    ? "text-green-700"
                    : "text-red-700"
                }`}
              >
                {notification.type === "success"
                  ? "Thành công"
                  : "Thông báo lỗi"}
              </p>

              <p className="mt-1 break-words text-sm text-gray-600">
                {notification.message}
              </p>
            </div>

            {/* Đóng thông báo */}
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => setNotification(null)}
              className="shrink-0 text-xl leading-none text-gray-400 hover:text-gray-800"
            >
              ×
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
