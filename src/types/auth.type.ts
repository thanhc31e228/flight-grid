export type LoginRequest = {
  username: string;
  password: string;
};

export type LoginData = {
  accessToken: string;
  refreshToken: string;
  fullName: string;
  username: string;
};

export type LoginResponse = {
  data: LoginData;
  message: string;
  status: number;
};

export type User = {
  username: string;
  fullName: string;
};
