import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { authService } from "../../services/auth/auth.service";
import { useUser } from "../../context/UserContext";

export default function LoginPage() {
  const navigate = useNavigate();
  const { refreshUser } = useUser();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (loading || success) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await authService.login({
        username: username.trim(),
        password,
      });

      // Lưu token vào localStorage
      localStorage.setItem("accessToken", response.data.accessToken);

      localStorage.setItem("refreshToken", response.data.refreshToken);

      // Cập nhật thông tin người dùng trong Context
      refreshUser();

      // Thông báo thành công
      setSuccess("Đăng nhập thành công!");

      // Chuyển hướng về trang chủ sau 1 giây
      setTimeout(() => {
        navigate("/", { replace: true });
      }, 1000);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Đăng nhập thất bại");
    } finally {
      setLoading(false);
    }
  };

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
              placeholder="Nhập username"
              autoComplete="username"
              required
              disabled={loading || !!success}
              className="w-full border border-gray-300 rounded-md px-3 py-2 outline-none focus:border-blue-500"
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
              placeholder="Nhập password"
              autoComplete="current-password"
              required
              disabled={loading || !!success}
              className="w-full border border-gray-300 rounded-md px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>

          {/* Thông báo lỗi */}
          {error && (
            <div
              role="alert"
              className="bg-red-100 text-red-600 text-sm p-3 rounded-md"
            >
              {error}
            </div>
          )}

          {/* Thông báo thành công */}
          {success && (
            <div
              role="status"
              className="bg-green-100 text-green-700 text-sm p-3 rounded-md"
            >
              {success}
            </div>
          )}

          {/* Button */}
          <button
            type="submit"
            disabled={loading || !!success}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
      </div>
    </div>
  );
}
