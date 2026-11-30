import { useState } from "react";
import { SettingsMenu } from "../../types/settings";
import { SETTINGS_MENU_ITEMS } from "./settings.menu";
import CoordinateSettings from "./CoordinateSettings";
import PlaceSettings from "./PlaceSettings";
import CenterSettings from "./CenterSettings";
import SettingsHeader from "./SettingsHeader";
import SettingsSidebar from "./SettingsSidebar";
import { Place } from "../../features/places/place.types";

import { useUser } from "../../context/UserContext";

type Props = {
  labelInput: string;
  onLabelInputChange: (value: string) => void;
  onSaveLabels: (labels: string[]) => Promise<void>;
  onFocusLocation: (loc: Place) => void;
  onBack: () => void;
};

export default function SettingsPage({
  labelInput,
  onLabelInputChange,
  onSaveLabels,
  onFocusLocation,
  onBack,
}: Props) {
  const [activeMenu, setActiveMenu] = useState<SettingsMenu>("coordinates");

  // Lấy thông tin người dùng từ Context
  const { user, clearUser } = useUser();

  // Xử lý đăng xuất
  const handleLogout = () => {
    const confirmed = window.confirm("Bạn có chắc chắn muốn đăng xuất không?");

    if (!confirmed) return;

    clearUser();
  };
  const renderContent = () => {
    switch (activeMenu) {
      case "coordinates":
        return (
          <CoordinateSettings
            labelInput={labelInput}
            onLabelInputChange={onLabelInputChange}
            onSaveLabels={onSaveLabels}
          />
        );

      case "places":
        return <PlaceSettings onFocus={handleFocusLocation} />;

      case "center":
        return <CenterSettings />;

      default:
        return null;
    }
  };
  const handleFocusLocation = (loc: Place) => {
    onBack();
    onFocusLocation(loc);
  };
  return (
    <div className="flex h-full min-h-0 flex-col bg-gray-50">
      <SettingsHeader onBack={onBack} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar */}
        <div className="flex shrink-0 flex-col border-r border-gray-200 bg-white">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SettingsSidebar activeMenu={activeMenu} onSelect={setActiveMenu} />
          </div>

          {/* Thông tin tài khoản */}
          <div className="border-t border-gray-200 p-4">
            <div className="mb-3">
              <p className="text-xs text-gray-500">Tài khoản đang đăng nhập</p>

              <p className="mt-1 text-sm font-semibold text-gray-800">
                {user?.username}
              </p>
            </div>

            {/* Nút đăng xuất */}
            <button
              type="button"
              onClick={handleLogout}
              className="w-full rounded-md bg-red-50 px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-100"
            >
              Đăng xuất
            </button>
          </div>
        </div>

        {/* Nội dung cài đặt */}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-5xl">{renderContent()}</div>
        </main>
      </div>
    </div>
  );
}
