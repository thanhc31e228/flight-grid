export type UserRole = "user" | "admin";

export type UserStatus = "ACTIVE" | "INACTIVE";

export type User = {
  userId: number;
  username: string;
  roles: UserRole[];
  status?: UserStatus;
};

export type LoginRequest = {
  username: string;
  password: string;
};

export type LoginData = Pick<User, "username"> & {
  accessToken: string;
  refreshToken: string;
};

export type LoginResponse = {
  data: LoginData;
  message: string;
  status: number;
};
