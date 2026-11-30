import { LoginRequest, LoginResponse } from "../../types/auth.type";

class AuthService {
  private readonly baseUrl = process.env.REACT_APP_BASE_URL_BACKEND;

  async login(body: LoginRequest): Promise<LoginResponse> {
    const response = await fetch(`${this.baseUrl}/api/auth/access`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const result: LoginResponse = await response.json();

    if (!response.ok || result.status !== 200) {
      throw new Error(result.message || "Đăng nhập thất bại");
    }

    if (!result.data?.accessToken || !result.data?.refreshToken) {
      throw new Error("Token trả về không hợp lệ");
    }

    return result;
  }
}

export const authService = new AuthService();
