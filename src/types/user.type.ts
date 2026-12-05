export type UserRole = "user" | "admin";

export type UserStatus = "ACTIVE" | "INACTIVE";

export interface UserAccount {
  id: number;
  username: string;
  fullName: string;
  status: UserStatus;
  roles: UserRole[];
}

export interface CreateUserRequest {
  username: string;
  fullName: string;
  password: string;
  status: UserStatus;
  roles: UserRole[];
}

export interface UpdateUserRequest {
  username: string;
  fullName: string;
  password?: string;
  status: UserStatus;
  roles: UserRole[];
}
