import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Home } from "./src/Home";
import { Welcome } from "./src/Welcome";
import { useSetup } from "./src/setup";
import { zoom } from "./src/size";

export default function App() {
  const setup = useSetup();
  const [known] = useState(setup.welcomed);
  // drawn anew when a tablet's window crosses into another size
  const size = zoom(useWindowDimensions());
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {setup.welcomed ? <Home key={size} {...setup} /> : <Welcome key={size} {...setup} again={known} />}
    </SafeAreaProvider>
  );
}
