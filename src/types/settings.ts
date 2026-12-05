export type SettingsMenu = "coordinates" | "places" | "center" | "users";

export type SettingsMenuItem = {
  id: SettingsMenu;
  label: string;
  description: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
};
