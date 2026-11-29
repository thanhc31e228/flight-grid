import MapTiler from "./app/MapTiler";
import MakerProvider from "./context/MakerContext";
import MapProvider from "./context/MapContext";
import { PlaceProvider } from "./context/PlaceContext";
import { UserProvider } from "./context/UserContext";

function App() {
  return (
    <UserProvider>
      <MapProvider>
        <MakerProvider>
          <PlaceProvider>
            <MapTiler />
          </PlaceProvider>
        </MakerProvider>
      </MapProvider>
    </UserProvider>
  );
}

export default App;
