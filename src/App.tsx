import { Routes, Route, Navigate, HashRouter } from "react-router-dom";

import MapTiler from "./components/controls/MapTiler";

import MakerProvider from "./context/MakerContext";
import MapProvider from "./context/MapContext";
import { UserProvider, useUser } from "./context/UserContext";
import LoginPage from "./components/pages/LoginPage";
import { OrganizationProvider } from "./context/OrganizationContext";
import PlaceProvider from "./context/PlaceContext";

function ProtectedMap() {
  const { user } = useUser();

  // Chưa đăng nhập hoặc token không hợp lệ
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <MapProvider>
      <OrganizationProvider>
        <MakerProvider>
          <PlaceProvider>
            <MapTiler />
          </PlaceProvider>
        </MakerProvider>
      </OrganizationProvider>
    </MapProvider>
  );
}

function App() {
  return (
    <HashRouter>
      <UserProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route path="/" element={<ProtectedMap />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </UserProvider>
    </HashRouter>
  );
}

export default App;
