import type {
  AppPatch,
  AppReviewInput,
  Category,
  CategoryOrganizationResult,
  CategoryInput,
  DashboardPayload,
  DashboardProfile,
  DashboardProfileInput,
  Favorite,
  FavoriteInput,
  LayoutPreset,
  LayoutPresetImport,
  PreferencesPatch,
  SystemDiagnostics,
  WallpaperDescriptor,
  WeatherMetric,
  WidgetLayoutInput,
} from "../shared/contracts";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init?.body
      ? { "content-type": "application/json", ...init.headers }
      : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(body?.error ?? "DockDeck kon de wijziging niet opslaan.");
  }
  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}

export const api = {
  dashboard: () => request<DashboardPayload>("/api/dashboard"),
  weather: () => request<WeatherMetric>("/api/weather"),
  uploadWallpaper: async (file: File) => {
    const response = await fetch("/api/wallpaper", {
      method: "PUT",
      headers: { "content-type": file.type },
      body: file,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(body?.error ?? "Wallpaper kon niet worden opgeslagen.");
    }
    return (await response.json()) as WallpaperDescriptor;
  },
  removeWallpaper: () => request<void>("/api/wallpaper", { method: "DELETE" }),
  sync: () => request("/api/discovery/sync", { method: "POST" }),
  auditWidgets: () =>
    request<{ integrations: DashboardPayload["integrations"] }>(
      "/api/widgets/audit",
      { method: "POST" },
    ),
  enableAllWidgets: () =>
    request<{ apps: DashboardPayload["apps"] }>("/api/widgets/enable-all", {
      method: "POST",
    }),
  reviewApps: (input: AppReviewInput) =>
    request<void>("/api/apps/review", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateApp: (id: string, patch: AppPatch) =>
    request(`/api/apps/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteApp: (id: string) => request(`/api/apps/${id}`, { method: "DELETE" }),
  createCategory: (input: CategoryInput) =>
    request<Category>("/api/categories", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateCategory: (id: string, input: Partial<CategoryInput>) =>
    request<Category>(`/api/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteCategory: (id: string) =>
    request(`/api/categories/${id}`, { method: "DELETE" }),
  organizeCategories: () =>
    request<CategoryOrganizationResult>("/api/categories/organize", {
      method: "POST",
    }),
  createFavorite: (input: FavoriteInput) =>
    request<Favorite>("/api/favorites", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateFavorite: (id: string, input: Partial<FavoriteInput>) =>
    request<Favorite>(`/api/favorites/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteFavorite: (id: string) =>
    request(`/api/favorites/${id}`, { method: "DELETE" }),
  updatePreferences: (patch: PreferencesPatch) =>
    request("/api/preferences", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  updateWidgetLayout: (input: WidgetLayoutInput) =>
    request<{ saved: true }>("/api/widget-layout", {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  createLayoutPreset: (name: string) =>
    request<LayoutPreset>("/api/layout-presets", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  applyLayoutPreset: (id: string) =>
    request<{ applied: true }>(`/api/layout-presets/${id}/apply`, {
      method: "POST",
    }),
  deleteLayoutPreset: (id: string) =>
    request(`/api/layout-presets/${id}`, { method: "DELETE" }),
  importLayoutPreset: (payload: LayoutPresetImport) =>
    request<LayoutPreset>("/api/layout-presets/import", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  diagnostics: () => request<SystemDiagnostics>("/api/diagnostics"),
  updateIntegrationCredentials: (id: string, values: Record<string, string>) =>
    request<{ saved: true }>(
      `/api/integrations/${encodeURIComponent(id)}/credentials`,
      {
        method: "PUT",
        body: JSON.stringify({ values }),
      },
    ),
  importBackup: (payload: unknown) =>
    request("/api/import", { method: "POST", body: JSON.stringify(payload) }),
  createDashboardProfile: (input: DashboardProfileInput) =>
    request<DashboardProfile>("/api/profiles", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  applyDashboardProfile: (id: string) =>
    request<{ applied: true }>(
      `/api/profiles/${encodeURIComponent(id)}/apply`,
      { method: "POST" },
    ),
  updateDashboardProfile: (id: string, input: DashboardProfileInput) =>
    request<DashboardProfile>(`/api/profiles/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteDashboardProfile: (id: string) =>
    request<void>(`/api/profiles/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};
