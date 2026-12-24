import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { CruceroExperience } from "./components/CruceroExperience";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CruceroExperience />
  </StrictMode>
);
