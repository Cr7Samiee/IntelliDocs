import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import Avatar from "../components/Avatar";
import Select from "../components/Select";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { DEFAULT_AI_MODEL_ID } from "../services/models";

const TABS = [
  { id: "profile", label: "Profile & Account", icon: "person" },
  { id: "appearance", label: "Appearance", icon: "palette" },
  { id: "ai", label: "AI & RAG", icon: "tune" },
  { id: "notifications", label: "Notifications", icon: "notifications" },
  { id: "security", label: "Security & Data", icon: "shield" },
];

const inputClass =
  "w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary";

const cardClass =
  "flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm";

function ToggleRow({ id, label, description, checked, onChange }) {
  return (
    <div className="flex items-start justify-between gap-gutter-md rounded border border-light-outline-variant/40 bg-light-surface-container-low/40 p-gutter-md">
      <div className="flex flex-col gap-gutter-xs">
        <label htmlFor={id} className="cursor-pointer font-title text-title-sm text-light-on-surface">
          {label}
        </label>
        <p className="font-body text-body-sm text-light-on-surface-variant">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 ${
          checked ? "bg-light-primary" : "bg-light-outline-variant"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-light-on-primary shadow transition-transform duration-state-change ${
            checked ? "translate-x-5" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const showToast = useToast();
  const {
    user,
    updateUser,
    preferences,
    updatePreferences,
    signOut,
    documents,
    resetWorkspace,
    aiModels,
    aiModelsLoading,
    aiModelsError,
    userDefaultAiModel,
    ollamaAvailable,
    ollamaError,
    refreshAiModels,
    saveDefaultAiModel,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState("profile");
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState(user.role ?? "AI Research Lead");
  const [confirmReset, setConfirmReset] = useState(false);

  const [selectedAiModel, setSelectedAiModel] = useState(
    userDefaultAiModel || DEFAULT_AI_MODEL_ID,
  );
  const [savingAiModel, setSavingAiModel] = useState(false);

  useEffect(() => {
    setSelectedAiModel(userDefaultAiModel || DEFAULT_AI_MODEL_ID);
  }, [userDefaultAiModel]);

  const selectedAiModelInfo = aiModels.find(
    (model) => model.id === selectedAiModel,
  );
  const currentDefaultAiModelInfo = aiModels.find(
    (model) => model.id === userDefaultAiModel,
  );
  const registryDefaultAiModel =
    aiModels.find((model) => model.is_default) ||
    aiModels.find((model) => model.id === DEFAULT_AI_MODEL_ID);

  async function handleSaveAiModel(event) {
    event.preventDefault();

    if (!selectedAiModelInfo) {
      showToast("Choose a supported AI model.");
      return;
    }

    if (!selectedAiModelInfo.installed) {
      showToast(
        "That model is not installed in Ollama. Install it first or choose an installed model.",
      );
      return;
    }

    setSavingAiModel(true);

    try {
      await saveDefaultAiModel(selectedAiModel);
      showToast(
        `${selectedAiModelInfo.display_name} saved as your default AI model.`,
      );
    } catch (error) {
      console.error("Failed to save AI model preference:", error);
      showToast(
        error.message || "Unable to save AI model preference.",
      );
    } finally {
      setSavingAiModel(false);
    }
  }

  async function handleRestoreDefaultAiModel() {
    const defaultModel = registryDefaultAiModel;

    if (defaultModel && !defaultModel.installed) {
      showToast(
        "Llama 3.1 8B is not installed locally. Install it in Ollama before restoring it.",
      );
      return;
    }

    setSavingAiModel(true);

    try {
      await saveDefaultAiModel(DEFAULT_AI_MODEL_ID);
      setSelectedAiModel(DEFAULT_AI_MODEL_ID);
      showToast(
        "Llama 3.1 8B restored as your default AI model.",
      );
    } catch (error) {
      console.error(
        "Failed to restore default AI model:",
        error,
      );
      showToast(
        error.message || "Unable to restore default AI model.",
      );
    } finally {
      setSavingAiModel(false);
    }
  }

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const apiBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:8000";

  function handleSaveProfile(event) {
    event.preventDefault();
    if (!name.trim() || !email.trim()) {
      showToast("Name and email cannot be empty.");
      return;
    }
    updateUser({ name: name.trim(), email: email.trim(), role: role.trim() });
    showToast("Profile settings saved.");
  }

  function handleUpdatePassword(event) {
    event.preventDefault();
    setPasswordError("");

    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    const strong =
      newPassword.length >= 8 &&
      /[A-Z]/.test(newPassword) &&
      /[a-z]/.test(newPassword) &&
      /[0-9]/.test(newPassword) &&
      /[^A-Za-z0-9]/.test(newPassword);

    if (!strong) {
      setPasswordError(
        "New password must be 8+ characters with uppercase, lowercase, number, and symbol.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    showToast("Password updated locally. Sync will apply once auth backend is wired.");
  }

  function handleResetWorkspace() {
    resetWorkspace();
    setConfirmReset(false);
    setName("");
    setEmail("");
    setRole("");
    showToast("Workspace settings and data cleared.");
  }

  return (
    <AppLayout title="Settings">
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-gutter-xl p-gutter-lg lg:p-page-margin">
        <header className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Workspace Settings
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Manage your account profile, interface appearance, AI retrieval defaults, and notifications.
          </p>
        </header>

        <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
          <nav
            aria-label="Settings sections"
            className="flex gap-gutter-xs overflow-x-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-sm shadow-sm lg:col-span-3 lg:flex-col"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-gutter-sm rounded px-gutter-md py-gutter-sm text-left font-label text-label-lg transition-colors duration-state-change ${
                    isActive
                      ? "bg-light-surface-container-low text-light-primary"
                      : "text-light-on-surface-variant hover:bg-light-surface-container-low/60 hover:text-light-on-surface"
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-title-lg"
                    style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <section className="flex flex-col gap-gutter-lg lg:col-span-9">
            {activeTab === "profile" && (
              <>
                <form onSubmit={handleSaveProfile} className={cardClass}>
                  <div className="flex flex-col justify-between gap-gutter-md border-b border-light-outline-variant/40 pb-gutter-md sm:flex-row sm:items-center">
                    <div className="flex items-center gap-gutter-md">
                      <Avatar className="h-14 w-14" initialsClassName="text-title-lg" />
                      <div>
                        <h2 className="font-headline text-headline-sm text-light-on-surface">
                          {user.name}
                        </h2>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {user.email} · {user.plan}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex w-fit items-center gap-gutter-xs rounded-full bg-light-surface-container-low px-gutter-md py-gutter-xs font-label text-label-md text-light-primary">
                      <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                        verified
                      </span>
                      {user.plan}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="settings-name" className="font-label text-label-md text-light-on-surface">
                        Full Name
                      </label>
                      <input
                        id="settings-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="settings-email" className="font-label text-label-md text-light-on-surface">
                        Work Email
                      </label>
                      <input
                        id="settings-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs sm:col-span-2">
                      <label htmlFor="settings-role" className="font-label text-label-md text-light-on-surface">
                        Workspace Role
                      </label>
                      <input
                        id="settings-role"
                        type="text"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        placeholder="e.g. ML Engineer, Research Lead"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-gutter-sm rounded bg-light-primary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container"
                    >
                      Save Profile
                    </button>
                  </div>
                </form>

                <div className={cardClass}>
                  <div className="flex items-center justify-between gap-gutter-md">
                    <div>
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        Workspace Usage
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Active documents and vector storage allocation for your account.
                      </p>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface">
                      {documents.length} documents
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex justify-between font-body text-body-sm text-light-on-surface-variant">
                      <span>0 B used</span>
                      <span>0 B total (0%)</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-light-surface-container">
                      <div className="h-full w-[0%] rounded-full bg-light-primary" />
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === "appearance" && (
              <div className={cardClass}>
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Theme &amp; Display
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Choose your preferred color mode and default document library layout.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                  {[
                    {
                      id: "light",
                      label: "Light Mode",
                      description: "Clean high-contrast daylight workspace.",
                      icon: "light_mode",
                    },
                    {
                      id: "dark",
                      label: "Dark Mode",
                      description: "Low-glare palette for late study sessions.",
                      icon: "dark_mode",
                    },
                  ].map((option) => {
                    const selected = preferences.theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          updatePreferences({ theme: option.id });
                          showToast(`Switched to ${option.label}.`);
                        }}
                        className={`flex items-start gap-gutter-md rounded-md border p-gutter-md text-left transition-colors duration-state-change ${
                          selected
                            ? "border-light-primary bg-light-surface-container-low"
                            : "border-light-outline-variant/60 bg-light-surface-container-lowest hover:bg-light-surface-container-low/50"
                        }`}
                      >
                        <span
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded ${
                            selected
                              ? "bg-light-primary text-light-on-primary"
                              : "bg-light-surface-container text-light-on-surface-variant"
                          }`}
                        >
                          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                            {option.icon}
                          </span>
                        </span>
                        <div className="flex flex-col gap-gutter-xs">
                          <span className="font-title text-title-sm text-light-on-surface">
                            {option.label}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {option.description}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-md">
                  <label
                    htmlFor="default-doc-view"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Default My Documents Layout
                  </label>
                  <Select
                    id="default-doc-view"
                    size="md"
                    value={preferences.defaultDocView}
                    onChange={(e) => {
                      updatePreferences({ defaultDocView: e.target.value });
                      showToast(`Default library view set to ${e.target.value}.`);
                    }}
                    wrapperClassName="w-full max-w-xs"
                    className="w-full"
                  >
                    <option value="grid">Grid View</option>
                    <option value="list">List View</option>
                  </Select>
                </div>

                <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant/40 pt-gutter-md">
                  <span className="font-label text-label-md text-light-on-surface">
                    Configured Backend API Base URL
                  </span>
                  <code className="w-fit rounded bg-light-surface-container px-gutter-md py-gutter-xs font-mono text-mono-sm text-light-on-surface-variant">
                    {apiBaseUrl}
                  </code>
                </div>
              </div>
            )}

            {activeTab === "ai" && (
              <>
                <div className={cardClass}>
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      AI Model Preference
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Choose which locally installed Ollama model is used by default for AI Chat and document AI operations.
                    </p>
                  </div>

                  {aiModelsError && (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-gutter-sm rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md"
                    >
                      <p className="font-body text-body-sm text-light-error">
                        {aiModelsError}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          refreshAiModels().catch(() => {})
                        }
                        className="inline-flex items-center gap-gutter-xs rounded border border-light-error/50 bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-label text-label-md text-light-error"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {!aiModelsError && ollamaAvailable === false && (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-gutter-sm rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md"
                    >
                      <p className="font-body text-body-sm text-light-error">
                        {ollamaError ||
                          "Ollama server is unavailable. Start Ollama locally and retry."}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          refreshAiModels().catch(() => {})
                        }
                        className="inline-flex items-center gap-gutter-xs rounded border border-light-error/50 bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-label text-label-md text-light-error"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                    <div className="flex flex-col gap-gutter-xs rounded border border-light-outline-variant/40 bg-light-surface-container-low/40 p-gutter-md">
                      <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                        Current Default Model
                      </span>
                      <span className="font-title text-title-md text-light-on-surface">
                        {currentDefaultAiModelInfo?.display_name ||
                          userDefaultAiModel}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {currentDefaultAiModelInfo
                          ? currentDefaultAiModelInfo.installed
                            ? "Installed locally in Ollama"
                            : "Not installed locally in Ollama"
                          : "Saved model preference"}
                      </span>
                    </div>

                    <div className="flex flex-col gap-gutter-xs rounded border border-light-outline-variant/40 bg-light-surface-container-low/40 p-gutter-md">
                      <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                        Built-in Default Model
                      </span>
                      <span className="font-title text-title-md text-light-on-surface">
                        {registryDefaultAiModel?.display_name ||
                          "Llama 3.1 8B"}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {registryDefaultAiModel
                          ? registryDefaultAiModel.installed
                            ? "Installed locally in Ollama"
                            : "Not installed locally in Ollama"
                          : "Registry default"}
                      </span>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSaveAiModel}
                    className="flex flex-col gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="settings-ai-model"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        Default AI Model
                      </label>

                      <Select
                        id="settings-ai-model"
                        size="md"
                        value={selectedAiModel}
                        onChange={(event) =>
                          setSelectedAiModel(event.target.value)
                        }
                        disabled={savingAiModel || aiModelsLoading || aiModels.length === 0}
                        wrapperClassName="w-full max-w-md"
                        className="w-full"
                      >
                        {aiModels.length === 0 && (
                          <option value={selectedAiModel}>
                            {aiModelsLoading
                              ? "Loading models..."
                              : "Models unavailable"}
                          </option>
                        )}

                        {aiModels.map((model) => (
                          <option
                            key={model.id}
                            value={model.id}
                            disabled={!model.installed}
                          >
                            {model.display_name}
                            {model.is_default ? " · Default" : ""}
                            {model.installed
                              ? " · Installed"
                              : " · Not installed"}
                          </option>
                        ))}
                      </Select>

                      {selectedAiModelInfo && (
                        <div className="flex flex-col gap-gutter-xs rounded border border-light-outline-variant/40 bg-light-surface-container-low/40 p-gutter-md">
                          <div className="flex flex-wrap items-center gap-gutter-sm">
                            <span className="font-title text-title-sm text-light-on-surface">
                              {selectedAiModelInfo.display_name}
                            </span>
                            <span
                              className={`inline-flex w-fit items-center rounded-full px-gutter-sm py-gutter-xs font-label text-label-sm ${
                                selectedAiModelInfo.installed
                                  ? "bg-light-primary/10 text-light-primary"
                                  : "bg-light-error-container/60 text-light-error"
                              }`}
                            >
                              {selectedAiModelInfo.installed
                                ? "Installed locally"
                                : "Not installed"}
                            </span>
                            {selectedAiModelInfo.is_default && (
                              <span className="inline-flex w-fit items-center rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                                Registry default
                              </span>
                            )}
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {selectedAiModelInfo.description}
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant">
                            {selectedAiModelInfo.id}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
                      <button
                        type="button"
                        onClick={handleRestoreDefaultAiModel}
                        disabled={
                          savingAiModel ||
                          aiModelsLoading ||
                          userDefaultAiModel === DEFAULT_AI_MODEL_ID
                        }
                        className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          restart_alt
                        </span>
                        Restore Llama 3.1 8B
                      </button>

                      <button
                        type="submit"
                        disabled={
                          savingAiModel ||
                          aiModelsLoading ||
                          !selectedAiModelInfo?.installed ||
                          selectedAiModel === userDefaultAiModel
                        }
                        className="inline-flex items-center gap-gutter-sm rounded bg-light-primary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingAiModel ? "Saving..." : "Save Model Preference"}
                      </button>
                    </div>
                  </form>
                </div>

                <div className={cardClass}>
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    AI &amp; RAG Preferences
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Configure how AI Chat, Summaries, and MCQ Generator behave across your documents.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="ai-style" className="font-label text-label-md text-light-on-surface">
                      Answer Verbosity
                    </label>
                    <Select
                      id="ai-style"
                      size="md"
                      value={preferences.ai.responseStyle}
                      onChange={(e) =>
                        updatePreferences({ ai: { responseStyle: e.target.value } })
                      }
                      wrapperClassName="w-full"
                      className="w-full"
                    >
                      <option value="concise">Concise (Direct &amp; brief)</option>
                      <option value="balanced">Balanced (Recommended)</option>
                      <option value="detailed">Detailed (In-depth explanations)</option>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="ai-topk" className="font-label text-label-md text-light-on-surface">
                      Retrieved Chunks (Top-K)
                    </label>
                    <Select
                      id="ai-topk"
                      size="md"
                      value={preferences.ai.topK}
                      onChange={(e) =>
                        updatePreferences({ ai: { topK: Number(e.target.value) } })
                      }
                      wrapperClassName="w-full"
                      className="w-full"
                    >
                      <option value={3}>3 chunks (Fastest)</option>
                      <option value={5}>5 chunks (Balanced)</option>
                      <option value={8}>8 chunks (Broad context)</option>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="summary-format" className="font-label text-label-md text-light-on-surface">
                      Default Summary Format
                    </label>
                    <Select
                      id="summary-format"
                      size="md"
                      value={preferences.ai.defaultSummaryFormat}
                      onChange={(e) =>
                        updatePreferences({ ai: { defaultSummaryFormat: e.target.value } })
                      }
                      wrapperClassName="w-full"
                      className="w-full"
                    >
                      <option value="executive">Executive Overview</option>
                      <option value="bullets">Key Takeaways</option>
                      <option value="detailed">Section-by-Section</option>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="mcq-count" className="font-label text-label-md text-light-on-surface">
                      Default MCQ Question Count
                    </label>
                    <Select
                      id="mcq-count"
                      size="md"
                      value={preferences.ai.defaultMcqCount}
                      onChange={(e) =>
                        updatePreferences({ ai: { defaultMcqCount: Number(e.target.value) } })
                      }
                      wrapperClassName="w-full"
                      className="w-full"
                    >
                      <option value={3}>3 questions</option>
                      <option value={5}>5 questions</option>
                      <option value={10}>10 questions</option>
                    </Select>
                  </div>
                </div>

                <ToggleRow
                  id="toggle-citations"
                  label="Show Inline Source Citations"
                  description="Attach clickable page and section chips beneath every AI assistant answer."
                  checked={preferences.ai.showCitations}
                  onChange={(value) => {
                    updatePreferences({ ai: { showCitations: value } });
                    showToast(value ? "Inline citations enabled." : "Inline citations hidden.");
                  }}
                />
                </div>
              </>
            )}

            {activeTab === "notifications" && (
              <div className={cardClass}>
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Notification Preferences
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Control which workspace alerts appear in your top bar notification center.
                  </p>
                </div>

                <div className="flex flex-col gap-gutter-md">
                  <ToggleRow
                    id="notif-indexing"
                    label="Document Indexing Complete"
                    description="Notify when uploaded PDFs, DOCX, PPTX, or notes finish embedding into pgvector."
                    checked={preferences.notifications.indexingComplete}
                    onChange={(value) =>
                      updatePreferences({ notifications: { indexingComplete: value } })
                    }
                  />
                  <ToggleRow
                    id="notif-errors"
                    label="Processing & OCR Errors"
                    description="Alert immediately if a document fails extraction or chunking."
                    checked={preferences.notifications.processingErrors}
                    onChange={(value) =>
                      updatePreferences({ notifications: { processingErrors: value } })
                    }
                  />
                  <ToggleRow
                    id="notif-digest"
                    label="Weekly Knowledge Digest"
                    description="Receive a summary of top queried documents and study quizzes."
                    checked={preferences.notifications.weeklyDigest}
                    onChange={(value) =>
                      updatePreferences({ notifications: { weeklyDigest: value } })
                    }
                  />
                </div>
              </div>
            )}

            {activeTab === "security" && (
              <>
                <form onSubmit={handleUpdatePassword} className={cardClass}>
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      Change Password
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Keep your IntelliDocs account secure with a strong password.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                    <div className="flex flex-col gap-gutter-xs sm:col-span-2">
                      <label htmlFor="pw-current" className="font-label text-label-md text-light-on-surface">
                        Current Password
                      </label>
                      <input
                        id="pw-current"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        className={inputClass}
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="pw-new" className="font-label text-label-md text-light-on-surface">
                        New Password
                      </label>
                      <input
                        id="pw-new"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Create strong password"
                        className={inputClass}
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="pw-confirm" className="font-label text-label-md text-light-on-surface">
                        Confirm New Password
                      </label>
                      <input
                        id="pw-confirm"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {passwordError && (
                    <p className="font-body text-body-sm text-light-error">{passwordError}</p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="rounded bg-light-primary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-primary transition-colors duration-state-change hover:bg-light-primary-container"
                    >
                      Update Password
                    </button>
                  </div>
                </form>

                <div className={cardClass}>
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      Session &amp; Workspace Data
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Sign out of your current session or restore the demo workspace back to defaults.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                    <button
                      type="button"
                      onClick={async () => {
                        await signOut();
                        showToast("Signed out of workspace.");
                        navigate("/login");
                      }}
                      className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        logout
                      </span>
                      Sign Out
                    </button>

                    {!confirmReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="inline-flex items-center gap-gutter-xs rounded border border-light-error/50 bg-light-error-container/40 px-gutter-md py-gutter-sm font-label text-label-md text-light-error transition-colors duration-state-change hover:bg-light-error-container"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          restart_alt
                        </span>
                        Reset Demo Data
                      </button>
                    ) : (
                      <div className="flex items-center gap-gutter-sm">
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          Restore defaults?
                        </span>
                        <button
                          type="button"
                          onClick={handleResetWorkspace}
                          className="rounded bg-light-error px-gutter-md py-gutter-xs font-label text-label-md text-light-on-error"
                        >
                          Confirm Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="rounded border border-light-outline-variant px-gutter-md py-gutter-xs font-label text-label-md text-light-on-surface"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </AppLayout>
  );
}
