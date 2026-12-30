import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Home } from "./src/Home";
import { Welcome } from "./src/Welcome";
import { useSetup } from "./src/setup";

export default function App() {
  const setup = useSetup();
  const [known] = useState(setup.welcomed);
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {setup.welcomed ? <Home {...setup} /> : <Welcome {...setup} again={known} />}
    </SafeAreaProvider>
  );
}
