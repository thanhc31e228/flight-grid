import { useState } from "react";

import type { SettingsMenu } from "../../types/settings";
import type { Place } from "../../features/places/place.types";

import CoordinateSettings from "./CoordinateSettings";
import PlaceSettings from "./PlaceSettings";
import CenterSettings from "./CenterSettings";
import ServerSettings from "./ServerSettings";
import SettingsHeader from "./SettingsHeader";
import SettingsSidebar from "./SettingsSidebar";

import UserManagementPage from "../pages/UserManagementPage";

import { useUser } from "../../context/UserContext";

type Props = {
  onFocusLocation: (loc: Place) => void;
  onBack: () => void;
};

export default function SettingsPage({ onFocusLocation, onBack }: Props) {
  const [activeMenu, setActiveMenu] = useState<SettingsMenu>("coordinates");

  const { user, clearUser } = useUser();

  const isAdmin = user?.roles?.includes("admin") ?? false;

  const handleLogout = () => {
    const confirmed = window.confirm("Bạn có chắc chắn muốn đăng xuất không?");

    if (!confirmed) return;

    clearUser();
  };

  const handleFocusLocation = (loc: Place) => {
    onBack();
    onFocusLocation(loc);
  };

  const menuButtonClass = (menu: SettingsMenu) => `
    w-full rounded-md px-4 py-2.5
    text-left text-sm transition-colors
    ${
      activeMenu === menu
        ? "bg-gray-200 font-medium text-gray-900"
        : "text-gray-600 hover:bg-gray-100"
    }
  `;

  const renderContent = () => {
    switch (activeMenu) {
      case "coordinates":
        return <CoordinateSettings />;

      case "places":
        return <PlaceSettings onFocus={handleFocusLocation} />;

      case "center":
        return <CenterSettings />;

      // case "server":
      //   return <ServerSettings />;

      case "users":
        return isAdmin ? (
          <UserManagementPage embedded />
        ) : (
          <CoordinateSettings />
        );

      default:
        return null;
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-gray-50">
      <SettingsHeader onBack={onBack} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* SIDEBAR */}

        <div className="flex shrink-0 flex-col border-r border-gray-200 bg-white">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SettingsSidebar activeMenu={activeMenu} onSelect={setActiveMenu} />

            {/* CÀI ĐẶT MÁY CHỦ - TẤT CẢ NGƯỜI DÙNG */}
            {/* 
              <div className="px-2">
                <button
                  type="button"
                  onClick={() => setActiveMenu("server")}
                  className={menuButtonClass("server")}
                >
                  Kết nối máy chủ
                </button>
              </div> */}

            {/* QUẢN LÝ TÀI KHOẢN - ADMIN */}

            {isAdmin && (
              <div className="px-2">
                <button
                  type="button"
                  onClick={() => setActiveMenu("users")}
                  className={menuButtonClass("users")}
                >
                  Quản lý tài khoản
                </button>
              </div>
            )}
          </div>

          {/* THÔNG TIN TÀI KHOẢN */}

          <div className="border-t border-gray-200 p-4">
            <div className="mb-3">
              <p className="text-xs text-gray-500">Tài khoản đang đăng nhập</p>

              <p className="mt-1 text-sm font-semibold text-gray-800">
                {user?.username}
              </p>

              <p className="mt-1 text-xs text-gray-500">
                {isAdmin ? "Quản trị viên" : "Người dùng"}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="
                w-full rounded-md bg-red-50
                px-4 py-2 text-sm font-medium
                text-red-600 transition-colors
                hover:bg-red-100
              "
            >
              Đăng xuất
            </button>
          </div>
        </div>

        {/* NỘI DUNG */}

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-5xl">{renderContent()}</div>
        </main>
      </div>
    </div>
  );
}
