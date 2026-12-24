import { Routes, Route, Navigate, HashRouter } from "react-router-dom";
import { useEffect } from "react";

import MapTiler from "./components/controls/MapTiler";

import MakerProvider from "./context/MakerContext";
import MapProvider from "./context/MapContext";
import { UserProvider, useUser } from "./context/UserContext";
import LoginPage from "./components/pages/LoginPage";
import { OrganizationProvider } from "./context/OrganizationContext";
import PlaceProvider from "./context/PlaceContext";

import { speechService } from "./services/speech.service";
import AppModeProvider from "./components/AppModeContext";
import ExerciseProvider from "./context/ExerciseContext";
import GridProvider from "./context/GridContext";
import UserManagementPage from "./components/pages/UserManagementPage";
import ChatProvider from "./context/ChatContext";
import ChatWidget from "./components/chat/ChatWidget";
function ProtectedMap() {
  const { user } = useUser();

  const backendUrl =
    process.env.REACT_APP_BASE_URL_BACKEND || "http://localhost:8080";

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <ChatProvider
      key={`${user.username}:${backendUrl}`}
      baseUrl={backendUrl}
      username={user.username}
    >
      <MapProvider>
        <OrganizationProvider>
          <AppModeProvider>
            <MakerProvider>
              <ExerciseProvider>
                <PlaceProvider>
                  <GridProvider>
                    <MapTiler />
                  </GridProvider>
                </PlaceProvider>
              </ExerciseProvider>
            </MakerProvider>
          </AppModeProvider>
        </OrganizationProvider>
      </MapProvider>

      <ChatWidget username={user.username} />
    </ChatProvider>
  );
}

function App() {
  useEffect(() => {
    const unlockAudio = async (event: Event) => {
      try {
        await speechService.unlock();
      } catch (error) {
        console.error("[AUDIO UNLOCK ERROR]", error);
      }
    };

    // Capture phase: nhận sự kiện trước các component con
    window.addEventListener("click", unlockAudio, true);
    window.addEventListener("pointerdown", unlockAudio, true);
    window.addEventListener("pointerup", unlockAudio, true);
    window.addEventListener("keydown", unlockAudio, true);

    // Tải trước audio
    speechService
      .preload([
        ...Array.from({ length: 10 }, (_, i) => String(i)),
        "top",
        "phuong-vi",
        "cu-ly",
        "do-cao",
        "lam",
        "linh",
        "mot",
        "muoi-hang-chuc",
        "muoi",
        "nghin",
        "tram",
      ])
      .then(() => {
        console.log("[AUDIO PRELOAD SUCCESS]");
      })
      .catch(console.error);

    return () => {
      window.removeEventListener("click", unlockAudio, true);
      window.removeEventListener("pointerdown", unlockAudio, true);
      window.removeEventListener("pointerup", unlockAudio, true);
      window.removeEventListener("keydown", unlockAudio, true);
    };
  }, []);

  return (
    <HashRouter>
      <UserProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route path="/" element={<ProtectedMap />} />
          <Route path="/users" element={<UserManagementPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </UserProvider>
    </HashRouter>
  );
}

export default App;
