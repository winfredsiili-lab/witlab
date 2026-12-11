import { createBrowserRouter, Outlet } from "react-router-dom";
import { AuthProvider, LocalDemoAuthProvider } from "../features/auth/AuthContext";
import { LoginPage, RegisterPage, RequireAuth } from "../features/auth/AuthPages";
import { AppLayout } from "../components/layout/AppLayout";
import { BrowsePage } from "../pages/BrowsePage";
import { DeckPage } from "../pages/DeckPage";
import { HomePage } from "../pages/HomePage";
import { LibraryPage } from "../pages/LibraryPage";
import { GeneratePage } from "../pages/GeneratePage";
import { NewSourcePage } from "../pages/NewSourcePage";
import { SourcePage } from "../pages/SourcePage";
import { ProgressPage } from "../pages/ProgressPage";
import { ReviewPage } from "../pages/ReviewPage";
import { SettingsPage } from "../pages/SettingsPage";
import { StudyPage } from "../pages/StudyPage";
import { WelcomePage } from "../pages/WelcomePage";
import { EmptyState } from "../components/feedback/Feedback";

const localPreviewRoutes = import.meta.env.DEV
  ? [
      {
        path: "/__preview/dashboard",
        element: (
          <LocalDemoAuthProvider>
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          </LocalDemoAuthProvider>
        ),
        children: [{ index: true, element: <HomePage demo /> }],
      },
    ]
  : [];

export const router = createBrowserRouter(
  [
  ...localPreviewRoutes,
  {
    element: (
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    ),
    children: [
      { path: "/", element: <WelcomePage /> },
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
      {
        element: (
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        ),
        children: [
      { path: "/home", element: <HomePage /> },
      { path: "/library", element: <LibraryPage /> },
      { path: "/browse", element: <BrowsePage /> },
      { path: "/progress", element: <ProgressPage /> },
      { path: "/settings", element: <SettingsPage /> },
      { path: "/review", element: <ReviewPage /> },
      { path: "/generate", element: <GeneratePage /> },
      { path: "/sources/new", element: <NewSourcePage /> },
      { path: "/sources/:sourceId", element: <SourcePage /> },
      { path: "/decks/:deckId", element: <DeckPage /> },
      { path: "/study/:sessionId", element: <StudyPage /> },
      { path: "*", element: <EmptyState title="Page not found">That address does not exist.</EmptyState> },
        ],
      },
    ],
  },
  ],
  {
    future: {
      v7_relativeSplatPath: true,
    },
  },
);
