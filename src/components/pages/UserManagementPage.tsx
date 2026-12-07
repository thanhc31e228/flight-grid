import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Link, Navigate } from "react-router-dom";
import { createPortal } from "react-dom";

import { useUser } from "../../context/UserContext";

import type { User, UserRole, UserStatus } from "../../types/auth.type";

import {
  userService,
  type SaveUserRequest,
} from "../../services/user/user.service";
import Loading from "../common/Loading";

type UserForm = Pick<User, "username"> & {
  userId?: number;
  password: string;
  role: UserRole;
};

const EMPTY_FORM: UserForm = {
  username: "",
  password: "",
  role: "user",
};

const INPUT_CLASS =
  "w-full px-3 py-2 text-sm border border-gray-300 rounded outline-none focus:border-gray-600 disabled:bg-gray-100";

const BUTTON_CLASS =
  "px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed";

const PRIMARY_BUTTON_CLASS =
  "px-4 py-2 text-sm bg-gray-800 text-white rounded hover:bg-black disabled:opacity-50";

type Props = {
  embedded?: boolean;
};

type Notification = {
  type: "success" | "error";
  message: string;
};

type LoadUsersOptions = {
  successMessage?: string;
  afterMutation?: boolean;
};

export default function UserManagementPage({ embedded = false }: Props) {
  const { user } = useUser();

  const [users, setUsers] = useState<User[]>([]);
  const [keyword, setKeyword] = useState("");
  const [form, setForm] = useState<UserForm | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notification, setNotification] = useState<Notification | null>(null);

  // Hiển thị lỗi trên toast và giữ lại thông báo trong form/trang
  const showError = useCallback((message: string) => {
    setError(message);
    setNotification({ type: "error", message });
  }, []);

  // Tự đóng thông báo; hủy timer nếu có thông báo mới hoặc rời trang
  useEffect(() => {
    if (!notification) return;

    const timeout = window.setTimeout(
      () => setNotification(null),
      notification.type === "success" ? 3000 : 5000,
    );

    return () => window.clearTimeout(timeout);
  }, [notification]);

  const isAdmin = user?.roles.includes("admin") ?? false;

  const isEditing = form?.userId !== undefined;

  // ========================================
  // LẤY DANH SÁCH TÀI KHOẢN
  // ========================================

  const loadUsers = useCallback(
    async ({
      successMessage,
      afterMutation = false,
    }: LoadUsersOptions = {}) => {
      setLoading(true);
      setError("");

      try {
        const data = await userService.getAll();

        setUsers(data);

        if (successMessage) {
          setNotification({
            type: "success",
            message: successMessage,
          });
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách tài khoản";

        // Không báo thao tác lưu thất bại nếu chỉ lỗi tải lại danh sách
        showError(
          afterMutation && successMessage
            ? `${successMessage}. Không thể tải lại danh sách: ${message}`
            : message,
        );
      } finally {
        setLoading(false);
      }
    },
    [showError],
  );

  useEffect(() => {
    if (isAdmin) {
      void loadUsers();
    }
  }, [isAdmin, loadUsers]);

  // ========================================
  // TÌM KIẾM
  // ========================================

  const filteredUsers = users.filter((account) =>
    account.username.toLowerCase().includes(keyword.trim().toLowerCase()),
  );

  // ========================================
  // MỞ FORM THÊM TÀI KHOẢN
  // ========================================

  const handleCreate = () => {
    setError("");
    setForm({ ...EMPTY_FORM });
  };

  // ========================================
  // MỞ FORM SỬA TÀI KHOẢN
  // ========================================

  const handleEdit = (account: User) => {
    if (account.userId === user?.userId) return;

    setError("");

    setForm({
      userId: account.userId,
      username: account.username,
      password: "",
      role: account.roles.includes("admin") ? "admin" : "user",
    });
  };

  // ========================================
  // LƯU TÀI KHOẢN
  // ========================================

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!form || saving || !isAdmin) return;

    if (form.userId !== undefined && form.userId === user?.userId) {
      return;
    }

    const username = form.username.trim();

    if (!username) {
      showError("Vui lòng nhập tên đăng nhập");
      return;
    }

    if (!isEditing && !form.password) {
      showError("Vui lòng nhập mật khẩu");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const data: SaveUserRequest = {
        username,
        roles: [form.role],
      };

      // Chỉ gửi password nếu người dùng nhập
      if (form.password) {
        data.password = form.password;
      }

      if (form.userId !== undefined) {
        await userService.update(form.userId, data);
      } else {
        await userService.create(data);
      }

      setForm(null);

      await loadUsers({
        successMessage: isEditing
          ? "Cập nhật tài khoản thành công"
          : "Thêm tài khoản thành công",
        afterMutation: true,
      });
    } catch (error) {
      showError(
        error instanceof Error ? error.message : "Không thể lưu tài khoản",
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // KHÓA / MỞ KHÓA TÀI KHOẢN
  // ========================================

  const handleToggleStatus = async (account: User) => {
    if (!isAdmin || saving) return;

    if (account.userId === user?.userId) return;

    if (account.status !== "ACTIVE" && account.status !== "INACTIVE") {
      return;
    }

    const nextStatus: UserStatus =
      account.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

    const action = nextStatus === "INACTIVE" ? "khóa" : "mở khóa";

    if (
      !window.confirm(
        `Bạn có muốn ${action} tài khoản "${account.username}" không?`,
      )
    ) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      await userService.updateStatus(account.userId, nextStatus);

      await loadUsers({
        successMessage:
          nextStatus === "INACTIVE"
            ? "Khóa tài khoản thành công"
            : "Mở khóa tài khoản thành công",
        afterMutation: true,
      });
    } catch (error) {
      showError(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật trạng thái",
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // KIỂM TRA QUYỀN TRUY CẬP
  // ========================================

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  // ========================================
  // GIAO DIỆN
  // ========================================

  return (
    <div
      className={
        embedded
          ? "w-full text-gray-800"
          : "h-screen overflow-y-auto bg-gray-50 text-gray-800"
      }
    >
      {loading && <Loading />}
      <div className={embedded ? "w-full" : "max-w-5xl mx-auto p-6"}>
        {/* Header */}
        {!embedded && (
          <Link to="/" className="text-sm text-gray-500 hover:text-black">
            ← Quay lại bản đồ
          </Link>
        )}

        <div
          className={`flex items-center justify-between ${
            embedded ? "mb-5" : "my-5"
          }`}
        >
          <div>
            <h1 className="text-xl font-semibold">Quản lý tài khoản</h1>

            <p className="text-sm text-gray-500 mt-1">
              Quản lý người dùng và phân quyền
            </p>
          </div>

          <button
            onClick={handleCreate}
            disabled={saving}
            className={PRIMARY_BUTTON_CLASS}
          >
            + Thêm tài khoản
          </button>
        </div>

        {/* Thông báo lỗi */}
        {error && !form && (
          <div className="mb-4 p-3 border border-red-200 rounded text-sm text-red-600">
            {error}
          </div>
        )}

        {/* Danh sách tài khoản */}
        <div className="bg-white border border-gray-200 rounded">
          {/* Tìm kiếm */}
          <div className="flex items-center justify-between gap-3 p-4 border-b">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm kiếm tên đăng nhập..."
              className={`${INPUT_CLASS} max-w-xs`}
            />

            <button
              onClick={() =>
                void loadUsers({
                  successMessage: "Làm mới danh sách thành công",
                })
              }
              disabled={loading || saving}
              className={BUTTON_CLASS}
            >
              Làm mới
            </button>
          </div>

          {/* Bảng tài khoản */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-gray-50 border-b text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium w-16">STT</th>

                  <th className="px-4 py-3 font-medium">Tên đăng nhập</th>

                  <th className="px-4 py-3 font-medium">Quyền</th>

                  <th className="px-4 py-3 font-medium">Trạng thái</th>

                  <th className="px-4 py-3 font-medium">Thao tác</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-gray-500">
                      Đang tải dữ liệu...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-gray-500">
                      Không có tài khoản nào
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((account, index) => {
                    const isSelf = account.userId === user.userId;

                    const isActive = account.status === "ACTIVE";

                    const isInactive = account.status === "INACTIVE";

                    return (
                      <tr key={account.userId} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-500">{index + 1}</td>

                        <td className="px-4 py-3 font-medium">
                          {account.username}
                        </td>

                        <td className="px-4 py-3">
                          <span className="px-2 py-1 border rounded text-xs">
                            {account.roles.join(", ") || "Chưa có quyền"}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isActive ? "bg-green-600" : "bg-gray-400"
                              }`}
                            />

                            {isActive
                              ? "Hoạt động"
                              : isInactive
                                ? "Đã khóa"
                                : "Không xác định"}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          {isSelf ? (
                            <span className="text-xs text-gray-400">
                              Tài khoản hiện tại
                            </span>
                          ) : (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleEdit(account)}
                                disabled={saving}
                                className={BUTTON_CLASS}
                              >
                                Sửa
                              </button>

                              <button
                                onClick={() => handleToggleStatus(account)}
                                disabled={saving || (!isActive && !isInactive)}
                                className={BUTTON_CLASS}
                              >
                                {isInactive ? "Mở khóa" : "Khóa"}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer bảng */}
          <div className="px-4 py-3 border-t text-sm text-gray-500">
            Hiển thị {filteredUsers.length}/{users.length} tài khoản
          </div>
        </div>
      </div>

      {/* Toast: render vào body để không bị cắt bởi Settings hoặc modal */}
      {notification &&
        createPortal(
          <div
            className={`fixed right-4 top-4 z-[9999] flex w-[calc(100%_-_2rem)] max-w-sm items-start gap-3 rounded-md border bg-white p-3 text-sm shadow-lg ${
              notification.type === "success"
                ? "border-green-200 text-green-700"
                : "border-red-200 text-red-700"
            }`}
          >
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current font-semibold"
            >
              {notification.type === "success" ? "✓" : "!"}
            </span>

            <div
              className="min-w-0 flex-1 break-words"
              role={notification.type === "success" ? "status" : "alert"}
            >
              <p className="font-semibold">
                {notification.type === "success"
                  ? "Thành công"
                  : "Thông báo lỗi"}
              </p>
              <p className="mt-1">{notification.message}</p>
            </div>

            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => setNotification(null)}
              className="shrink-0 px-1 text-lg leading-none text-gray-500 hover:text-gray-800"
            >
              ×
            </button>
          </div>,
          document.body,
        )}

      {/* Modal thêm / sửa tài khoản */}
      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-sm bg-white rounded-lg shadow-lg">
            {/* Header modal */}
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h2 className="font-semibold">
                {isEditing ? "Chỉnh sửa tài khoản" : "Thêm tài khoản"}
              </h2>

              <button
                type="button"
                disabled={saving}
                onClick={() => setForm(null)}
                className="text-xl text-gray-500 hover:text-black"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="p-5 space-y-4">
                {error && <p className="text-sm text-red-600">{error}</p>}

                {/* Tên đăng nhập */}
                <div>
                  <label className="block text-sm mb-1.5">Tên đăng nhập</label>

                  <input
                    required
                    disabled={isEditing || saving}
                    value={form.username}
                    autoComplete="off"
                    onChange={(event) =>
                      setForm({
                        ...form,
                        username: event.target.value,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>

                {/* Mật khẩu */}
                <div>
                  <label className="block text-sm mb-1.5">
                    {isEditing ? "Mật khẩu mới" : "Mật khẩu"}
                  </label>

                  <input
                    type="password"
                    required={!isEditing}
                    disabled={saving}
                    value={form.password}
                    autoComplete="new-password"
                    placeholder={
                      isEditing
                        ? "Để trống nếu không thay đổi"
                        : "Nhập mật khẩu"
                    }
                    onChange={(event) =>
                      setForm({
                        ...form,
                        password: event.target.value,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>

                {/* Quyền */}
                <div>
                  <label className="block text-sm mb-1.5">
                    Quyền tài khoản
                  </label>

                  <select
                    value={form.role}
                    disabled={saving}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        role: event.target.value as UserRole,
                      })
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="user">User - Người dùng</option>

                    <option value="admin">Admin - Quản trị viên</option>
                  </select>
                </div>
              </div>

              {/* Footer modal */}
              <div className="flex justify-end gap-2 px-5 py-4 border-t bg-gray-50 rounded-b-lg">
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  disabled={saving}
                  className={BUTTON_CLASS}
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className={PRIMARY_BUTTON_CLASS}
                >
                  {saving ? "Đang lưu..." : isEditing ? "Lưu" : "Tạo tài khoản"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
