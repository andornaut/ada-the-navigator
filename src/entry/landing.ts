// The landing page's Install button beside Play, on the kit's landing page setup: the browser's
// install prompt where it gives one, otherwise that browser's own install steps (the dialog
// homePagePlugin writes into pages/index.html), and hidden once installed. It imports only the
// kit's landing page module, so the landing page loads none of the game. In the production build
// it registers the router without installing a build, so an app installed from this page opens
// through the router, offline once the game's launch has installed a build.
import { DEFAULT_SERVICE_WORKER_URL } from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import { setupLandingPage } from "@andornaut/game-kit/runtime/web/pwa/dom/landingPage";

setupLandingPage(
  {
    installId: "install",
    register: import.meta.env.PROD,
    serviceWorkerUrl: DEFAULT_SERVICE_WORKER_URL,
    stepsId: "install-steps",
  },
  window,
);
