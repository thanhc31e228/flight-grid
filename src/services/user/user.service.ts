import { User, UserStatus } from "../../types/auth.type";

const BASE_URL = process.env.REACT_APP_BASE_URL_BACKEND;

const API_URL = `${BASE_URL}/api/v1/users`;

export type SaveUserRequest = Pick<User, "username" | "roles"> & {
  password?: string;
};

async function request(
  path = "",
  options: RequestInit = {},
): Promise<Response> {
  const token = localStorage.getItem("accessToken");

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const message = await response.text();

    throw new Error(message || "Thao tác thất bại");
  }

  return response;
}

export const userService = {
  // Lấy danh sách tài khoản
  async getAll(): Promise<User[]> {
    const response = await request();

    const result = await response.json();

    const users = Array.isArray(result) ? result : result.data;

    if (!Array.isArray(users)) {
      throw new Error("Dữ liệu tài khoản không hợp lệ");
    }

    return users;
  },

  // Thêm tài khoản
  async create(data: SaveUserRequest): Promise<void> {
    await request("", {
      method: "POST",
      body: JSON.stringify({
        ...data,
        status: "ACTIVE",
      }),
    });
  },

  // Cập nhật tài khoản
  async update(userId: number, data: SaveUserRequest): Promise<void> {
    await request(`/${userId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  // Khóa hoặc mở khóa tài khoản
  async updateStatus(userId: number, status: UserStatus): Promise<void> {
    await request(`/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },
};
