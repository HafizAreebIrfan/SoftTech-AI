import React from "react";
import { useApplyGlobalThemeVars } from "../infrastructure/store/themeStore";
import { RouterProvider } from "@tanstack/react-router";
import { router } from "../infrastructure/routes/AppRoutes";
import { ToastContainer } from "react-toastify";
import { useAuthSync } from "../hooks";
import { useAuthStore } from "../infrastructure/store/authStore";
import "react-toastify/dist/ReactToastify.css";
import AppLoading from "../presentation/components/common/apploading";
import { CriticalErrorModal } from "../presentation/components/common/CriticalErrorModal";
import { ServerOfflineBanner } from "../presentation/components/common/ServerOfflineBanner";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";

const App: React.FC = () => {
  useApplyGlobalThemeVars();
  useAuthSync();

  const authReady = useAuthStore((state) => state.authReady);

  if (!authReady) {
    return <AppLoading />;
  }

  return (
    <>
      <Analytics />
      <SpeedInsights />
      <RouterProvider router={router} />
      <ToastContainer />
      <CriticalErrorModal />
      <ServerOfflineBanner />
    </>
  );
};

export default App;
