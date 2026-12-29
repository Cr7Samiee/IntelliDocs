import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useUser } from "@clerk/react";
import AppLayout from "../components/AppLayout";
import Select from "../components/Select";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { DEFAULT_AI_MODEL_ID } from "../services/models";
import {
  deleteFlashcardDeck,
  fetchFlashcardDeck,
  fetchFlashcardDecks,
  generateFlashcards,
  reviewFlashcard,
} from "../services/flashcards";

const ALLOWED_MODELS = [
  { id: "llama3.1:8b", label: "Llama 3.1 8B" },
  { id: "qwen3:4b", label: "Qwen3 4B" },
];

const ALLOWED_MODEL_IDS = ALLOWED_MODELS.map((model) => model.id);

const RECOMMENDED_CARD_COUNT = 5;
const CARD_COUNT_PRESETS = [5, 10, 15];

const REVIEW_OPTIONS = [
  {
    value: "again",
    label: "Again",
    icon: "replay",
    activeClass:
      "border-light-error/70 bg-light-error-container/40 text-light-error",
  },
  {
    value: "good",
    label: "Good",
    icon: "thumb_up",
    activeClass:
      "border-light-primary bg-light-primary/15 text-light-primary",
  },
  {
    value: "easy",
    label: "Easy",
    icon: "check_circle",
    activeClass:
      "border-success/70 bg-success-container/40 text-success",
  },
];

const REVIEW_LABELS = Object.fromEntries(
  REVIEW_OPTIONS.map((option) => [option.value, option.label]),
);

function formatDeckDate(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatReviewTime(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getDeckDocumentName(deck, documents) {
  const matched = documents.find(
    (document) => document.id === deck?.document_id,
  );

  if (matched?.name) return matched.name;

  const title = typeof deck?.title === "string" ? deck.title : "";
  if (title.startsWith("Flashcards: ")) {
    return title.slice("Flashcards: ".length);
  }

  return "Document unavailable";
}

function getModelLabel(modelId, aiModels) {
  if (!modelId) return "—";

  const registered = aiModels.find((model) => model.id === modelId);
  if (registered?.display_name) return registered.display_name;

  const allowed = ALLOWED_MODELS.find((model) => model.id === modelId);
  if (allowed) return allowed.label;

  return modelId;
}

export default function Flashcards() {
  const showToast = useToast();
  const [searchParams] = useSearchParams();
  const { user: clerkUser } = useUser();
  const clerkUserId = clerkUser?.id ?? null;

  const {
    documents,
    documentsLoading,
    documentsError,
    fetchDocuments,
    aiModels,
    aiModelsLoading,
    aiModelsError,
    ollamaAvailable,
    refreshAiModels,
    userDefaultAiModel,
    getAuthToken,
  } = useWorkspace();

  const processedDocuments = useMemo(
    () => documents.filter((document) => document.status === "Completed"),
    [documents],
  );

  const requestedDocId = searchParams.get("doc");

  const [selectedDocId, setSelectedDocId] = useState("");
  const [selectedModel, setSelectedModel] = useState(
    ALLOWED_MODEL_IDS.includes(userDefaultAiModel)
      ? userDefaultAiModel
      : DEFAULT_AI_MODEL_ID,
  );
  const [cardCount, setCardCount] = useState(
    String(RECOMMENDED_CARD_COUNT),
  );

  const [decks, setDecks] = useState([]);
  const [decksLoading, setDecksLoading] = useState(true);
  const [decksError, setDecksError] = useState(null);
  const [lastGenerated, setLastGenerated] = useState(null);

  const [view, setView] = useState("decks");
  const [activeDeck, setActiveDeck] = useState(null);
  const [studyCards, setStudyCards] = useState([]);
  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState(null);

  const [reviewSaving, setReviewSaving] = useState(null);
  const [reviewError, setReviewError] = useState(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState(null);

  const [deckPendingDelete, setDeckPendingDelete] = useState(null);
  const [deletingDeckId, setDeletingDeckId] = useState(null);
  const [deckDeleteError, setDeckDeleteError] = useState(null);

  const decksRequestRef = useRef(0);
  const studyRequestRef = useRef(0);
  const generatingRef = useRef(false);
  const generationAbortRef = useRef(null);
  const generationRequestRef = useRef(0);
  const reviewSavingRef = useRef(false);
  const reviewRequestRef = useRef(0);
  const deleteRequestRef = useRef(0);

  const loadDecks = useCallback(
    async ({ silent = false } = {}) => {
      if (!clerkUserId) {
        setDecks([]);
        setDecksLoading(false);
        setDecksError(null);
        return;
      }

      const requestId = ++decksRequestRef.current;

      if (!silent) {
        setDecksLoading(true);
      }

      try {
        const result = await fetchFlashcardDecks(getAuthToken);

        if (requestId !== decksRequestRef.current) return;

        setDecks(Array.isArray(result?.decks) ? result.decks : []);
        setDecksError(null);
      } catch (error) {
        if (requestId !== decksRequestRef.current) return;

        console.error("Failed to load flashcard decks:", error);
        setDecksError(error.message || "Unable to load flashcard decks.");
      } finally {
        if (requestId === decksRequestRef.current) {
          setDecksLoading(false);
        }
      }
    },
    [clerkUserId, getAuthToken],
  );

  // Reset all account-scoped flashcard state and reload when the
  // authenticated Clerk user changes.
  useEffect(() => {
    decksRequestRef.current += 1;
    studyRequestRef.current += 1;
    generationRequestRef.current += 1;
    reviewRequestRef.current += 1;
    deleteRequestRef.current += 1;

    generationAbortRef.current?.abort();
    generationAbortRef.current = null;
    generatingRef.current = false;
    reviewSavingRef.current = false;

    setDecks([]);
    setDecksError(null);
    setDecksLoading(Boolean(clerkUserId));
    setLastGenerated(null);
    setView("decks");
    setActiveDeck(null);
    setStudyCards([]);
    setStudyIndex(0);
    setFlipped(false);
    setStudyLoading(false);
    setStudyError(null);
    setReviewSaving(null);
    setReviewError(null);
    setIsGenerating(false);
    setGenerationError(null);
    setDeckPendingDelete(null);
    setDeletingDeckId(null);
    setDeckDeleteError(null);
    setSelectedDocId("");
    setCardCount(String(RECOMMENDED_CARD_COUNT));
    setSelectedModel(DEFAULT_AI_MODEL_ID);

    if (clerkUserId) {
      void loadDecks();
    }
  }, [clerkUserId, loadDecks]);

  useEffect(
    () => () => {
      generationAbortRef.current?.abort();
    },
    [],
  );

  // Keep the selected source document valid as documents load/change.
  useEffect(() => {
    const requested = processedDocuments.find(
      (document) => document.id === requestedDocId,
    );

    if (requested) {
      setSelectedDocId((current) =>
        current === requested.id ? current : requested.id,
      );
      return;
    }

    setSelectedDocId((current) => {
      if (
        current &&
        processedDocuments.some((document) => document.id === current)
      ) {
        return current;
      }

      return processedDocuments[0]?.id ?? "";
    });
  }, [processedDocuments, requestedDocId]);

  // Use the user's saved default model when it is on the flashcard
  // allowlist, while keeping any manual in-page selection.
  useEffect(() => {
    if (ALLOWED_MODEL_IDS.includes(userDefaultAiModel)) {
      setSelectedModel(userDefaultAiModel);
    }
  }, [userDefaultAiModel, clerkUserId]);

  useEffect(() => {
    if (!deckPendingDelete) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape" && !deletingDeckId) {
        setDeckPendingDelete(null);
        setDeckDeleteError(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [deckPendingDelete, deletingDeckId]);

  const selectedModelInfo = aiModels.find(
    (model) => model.id === selectedModel,
  );
  const modelOptions = ALLOWED_MODELS.map((model) => {
    const info = aiModels.find((item) => item.id === model.id);
    return {
      ...model,
      displayName: info?.display_name || model.label,
      installed: info?.installed,
    };
  });
  const selectedModelNotInstalled =
    Boolean(selectedModelInfo) && selectedModelInfo.installed === false;
  const modelCheckFailed = Boolean(aiModelsError || ollamaAvailable === false);

  const activeDoc =
    processedDocuments.find((document) => document.id === selectedDocId) ??
    null;

  const currentCard = studyCards[studyIndex] ?? null;
  const reviewedCount = studyCards.filter(
    (card) => card.review_status && card.review_status !== "new",
  ).length;
  const studyProgress =
    studyCards.length > 0
      ? ((studyIndex + 1) / studyCards.length) * 100
      : 0;
  async function handleGenerate(event) {
    event.preventDefault();

    if (generatingRef.current) return;

    if (!activeDoc) {
      showToast("Select a processed document to generate flashcards.");
      return;
    }

    const parsedCount = Number(cardCount);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 30) {
      showToast("Please enter a card count between 1 and 30.");
      return;
    }

    const requestId = ++generationRequestRef.current;

    generatingRef.current = true;
    setIsGenerating(true);
    setGenerationError(null);
    setLastGenerated(null);

    const controller = new AbortController();
    generationAbortRef.current = controller;

    try {
      const result = await generateFlashcards(getAuthToken, {
        documentId: activeDoc.id,
        count: parsedCount,
        modelId: selectedModel,
        signal: controller.signal,
      });

      if (requestId !== generationRequestRef.current) return;

      const generatedDeck = result?.deck;
      const generatedCards = Array.isArray(result?.cards)
        ? result.cards
        : [];

      if (!generatedDeck?.id) {
        throw new Error("Flashcard generation returned no deck.");
      }

      const normalizedDeck = {
        ...generatedDeck,
        card_count: generatedCards.length,
      };

      setDecks((previous) => [
        normalizedDeck,
        ...previous.filter((deck) => deck.id !== normalizedDeck.id),
      ]);

      setLastGenerated({
        deckId: normalizedDeck.id,
        count: generatedCards.length,
      });

      const successMessage =
        result?.message ||
        `Generated ${generatedCards.length} flashcard${
          generatedCards.length === 1 ? "" : "s"
        }.`;

      showToast(successMessage);

      // Open the newly generated deck immediately in study mode.
      studyRequestRef.current += 1;
      setActiveDeck(normalizedDeck);
      setStudyCards(generatedCards);
      setStudyIndex(0);
      setFlipped(false);
      setStudyError(null);
      setStudyLoading(false);
      setReviewError(null);
      setReviewSaving(null);
      setView("study");

      void loadDecks({ silent: true });
    } catch (error) {
      if (requestId !== generationRequestRef.current) return;

      if (error?.name === "AbortError") {
        setGenerationError("Flashcard generation was cancelled.");
      } else {
        console.error("Failed to generate flashcards:", error);
        const message =
          error?.message || "Unable to generate flashcards. Please try again.";
        setGenerationError(message);
        showToast(message);
      }
    } finally {
      if (requestId === generationRequestRef.current) {
        if (generationAbortRef.current === controller) {
          generationAbortRef.current = null;
        }
        generatingRef.current = false;
        setIsGenerating(false);
      }
    }
  }

  const loadStudyDeck = useCallback(
    async (deckId, fallbackDeck = null) => {
      const requestId = ++studyRequestRef.current;

      setView("study");
      setActiveDeck((current) =>
        fallbackDeck ?? (current?.id === deckId ? current : null),
      );
      setStudyCards([]);
      setStudyIndex(0);
      setFlipped(false);
      setStudyError(null);
      setStudyLoading(true);
      setReviewError(null);
      setReviewSaving(null);

      try {
        const result = await fetchFlashcardDeck(getAuthToken, deckId);

        if (requestId !== studyRequestRef.current) return;

        const cards = Array.isArray(result?.cards) ? result.cards : [];
        const deck = result?.deck
          ? { ...result.deck, card_count: cards.length }
          : fallbackDeck;

        setActiveDeck(deck ?? null);
        setStudyCards(cards);
      } catch (error) {
        if (requestId !== studyRequestRef.current) return;

        console.error("Failed to load flashcard deck:", error);
        setStudyError(error.message || "Unable to load this flashcard deck.");
      } finally {
        if (requestId === studyRequestRef.current) {
          setStudyLoading(false);
        }
      }
    },
    [getAuthToken],
  );

  function openDeck(deck) {
    void loadStudyDeck(deck.id, deck);
  }

  function closeStudy() {
    studyRequestRef.current += 1;
    setView("decks");
    setActiveDeck(null);
    setStudyCards([]);
    setStudyIndex(0);
    setFlipped(false);
    setStudyLoading(false);
    setStudyError(null);
    setReviewError(null);
    setReviewSaving(null);
  }

  function goToCard(nextIndex) {
    if (studyCards.length === 0) return;

    const bounded = Math.min(
      Math.max(nextIndex, 0),
      studyCards.length - 1,
    );

    if (bounded === studyIndex) return;

    setStudyIndex(bounded);
    setFlipped(false);
    setReviewError(null);
  }

  function handleCardKeyDown(event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setFlipped((current) => !current);
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      goToCard(studyIndex + 1);
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToCard(studyIndex - 1);
    }
  }

  async function handleReview(status) {
    if (!currentCard || reviewSavingRef.current || !flipped) return;

    const requestId = ++reviewRequestRef.current;

    reviewSavingRef.current = true;
    setReviewSaving({ cardId: currentCard.id, status });
    setReviewError(null);

    try {
      const result = await reviewFlashcard(
        getAuthToken,
        currentCard.id,
        status,
      );

      if (requestId !== reviewRequestRef.current) return;

      const updatedCard = result?.card;

      setStudyCards((previous) =>
        previous.map((card) =>
          card.id === currentCard.id
            ? {
                ...card,
                ...(updatedCard ?? {}),
                review_status: updatedCard?.review_status ?? status,
              }
            : card,
        ),
      );

      showToast(`Review saved as ${REVIEW_LABELS[status] ?? status}.`);
    } catch (error) {
      if (requestId !== reviewRequestRef.current) return;

      console.error("Failed to save flashcard review:", error);
      const message = error?.message || "Unable to save your review.";
      setReviewError(message);
      showToast(message);
    } finally {
      if (requestId === reviewRequestRef.current) {
        reviewSavingRef.current = false;
        setReviewSaving(null);
      }
    }
  }

  async function confirmDeleteDeck() {
    if (!deckPendingDelete || deletingDeckId) return;

    const deck = deckPendingDelete;
    const requestId = ++deleteRequestRef.current;

    setDeletingDeckId(deck.id);
    setDeckDeleteError(null);

    try {
      await deleteFlashcardDeck(getAuthToken, deck.id);

      if (requestId !== deleteRequestRef.current) return;

      setDecks((previous) => previous.filter((item) => item.id !== deck.id));
      setDeckPendingDelete(null);
      setLastGenerated((current) =>
        current?.deckId === deck.id ? null : current,
      );

      if (activeDeck?.id === deck.id) {
        closeStudy();
      }

      showToast("Flashcard deck deleted.");

      await loadDecks({ silent: true });
    } catch (error) {
      if (requestId !== deleteRequestRef.current) return;

      console.error("Failed to delete flashcard deck:", error);
      setDeckDeleteError(error?.message || "Unable to delete flashcard deck.");
    } finally {
      if (requestId === deleteRequestRef.current) {
        setDeletingDeckId(null);
      }
    }
  }

  const header = (
    <header className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Flashcards
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Generate study decks from your processed documents and review them at
          your own pace.
        </p>
      </div>

      {view === "study" ? (
        <button
          type="button"
          onClick={closeStudy}
          className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          Back to Decks
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void loadDecks()}
          disabled={decksLoading}
          className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            refresh
          </span>
          Refresh Decks
        </button>
      )}
    </header>
  );

  return (
    <AppLayout title="Flashcards">
      <main className="scrollbar-subtle mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col gap-gutter-lg overflow-y-auto p-gutter-md sm:p-gutter-lg lg:p-page-margin">
        {header}

        {view === "study" ? (
          <section className="flex flex-col gap-gutter-lg">
            {activeDeck && (
              <div className="flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  {activeDeck.title || "Flashcard Deck"}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {getDeckDocumentName(activeDeck, documents)}
                  {" · "}
                  {getModelLabel(activeDeck.model_id, aiModels)}
                  {" · "}
                  {studyCards.length || activeDeck.card_count || 0} card
                  {(studyCards.length || activeDeck.card_count || 0) === 1
                    ? ""
                    : "s"}
                </p>
              </div>
            )}

            {studyLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="mx-auto flex w-full max-w-3xl flex-col gap-gutter-lg"
              >
                <div className="h-4 w-40 animate-pulse rounded bg-light-surface-container" />
                <div className="h-[460px] w-full animate-pulse rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest sm:h-[500px]" />
                <span className="sr-only">Loading flashcards...</span>
              </div>
            ) : studyError ? (
              <div
                role="alert"
                className="mx-auto flex w-full max-w-xl flex-col items-center gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl text-center shadow-sm"
              >
                <span
                  className="material-symbols-outlined text-headline-md text-light-error"
                  aria-hidden="true"
                >
                  error
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Could not load this deck
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {studyError}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
                  {activeDeck?.id && (
                    <button
                      type="button"
                      onClick={() =>
                        void loadStudyDeck(activeDeck.id, activeDeck)
                      }
                      className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary hover:bg-light-primary-container"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        refresh
                      </span>
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeStudy}
                    className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    Back to Decks
                  </button>
                </div>
              </div>
            ) : !currentCard ? (
              <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
                <span
                  className="material-symbols-outlined text-headline-lg text-light-primary"
                  aria-hidden="true"
                >
                  style
                </span>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  This deck has no cards
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Delete this deck or generate a new one from a processed
                  document.
                </p>
                <button
                  type="button"
                  onClick={closeStudy}
                  className="rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary"
                >
                  Back to Decks
                </button>
              </div>
            ) : (
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-gutter-lg">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      Card {studyIndex + 1} of {studyCards.length}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {reviewedCount}/{studyCards.length} reviewed
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-light-surface-container"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={studyCards.length}
                    aria-valuenow={studyIndex + 1}
                    aria-label={`Card ${studyIndex + 1} of ${studyCards.length}`}
                  >
                    <div
                      className="h-full rounded-full bg-light-primary transition-all duration-300 ease-out"
                      style={{ width: `${studyProgress}%` }}
                    />
                  </div>
                </div>

                <div className="flip-card h-[460px] w-full sm:h-[500px]">
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Flashcard ${studyIndex + 1}. ${
                      flipped
                        ? "Showing answer. Press Enter or Space to show question."
                        : "Showing question. Press Enter or Space to reveal answer."
                    }`}
                    onClick={() => setFlipped((current) => !current)}
                    onKeyDown={handleCardKeyDown}
                    className={`flip-card-inner h-full w-full cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface ${
                      flipped ? "is-flipped" : ""
                    }`}
                  >
                    <div
                      aria-hidden={flipped}
                      className="flip-card-face flex flex-col justify-between gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-md sm:p-gutter-xl"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="rounded-full bg-light-primary/10 px-gutter-sm py-gutter-xs font-label text-label-sm uppercase tracking-wider text-light-primary">
                          Question
                        </span>
                        {currentCard.review_status &&
                          currentCard.review_status !== "new" && (
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              Rated {REVIEW_LABELS[currentCard.review_status] ?? currentCard.review_status}
                            </span>
                          )}
                      </div>

                      <div className="scrollbar-subtle flex flex-1 items-center justify-center overflow-y-auto py-gutter-md">
                        <p className="text-center font-headline text-headline-md text-light-on-surface sm:text-headline-lg">
                          {currentCard.front}
                        </p>
                      </div>

                      <p className="text-center font-body text-body-sm text-light-on-surface-variant">
                        Click the card or press Space to reveal the answer
                      </p>
                    </div>

                    <div
                      aria-hidden={!flipped}
                      className="flip-card-face flip-card-back flex flex-col gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-md sm:p-gutter-xl"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="rounded-full bg-light-primary/10 px-gutter-sm py-gutter-xs font-label text-label-sm uppercase tracking-wider text-light-primary">
                          Answer
                        </span>
                        {currentCard.review_status &&
                          currentCard.review_status !== "new" && (
                            <span className="inline-flex items-center gap-gutter-xs rounded-full bg-success-container px-gutter-sm py-gutter-xs font-label text-label-sm text-on-success-container">
                              <span
                                className="material-symbols-outlined text-title-sm"
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                              Saved · {REVIEW_LABELS[currentCard.review_status] ?? currentCard.review_status}
                            </span>
                          )}
                      </div>

                      <div className="scrollbar-subtle flex flex-1 flex-col gap-gutter-md overflow-y-auto pr-gutter-xs">
                        <p className="whitespace-pre-wrap font-body text-body-lg leading-relaxed text-light-on-surface">
                          {currentCard.back}
                        </p>

                        <section className="flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant/60 bg-light-surface-container-low/60 p-gutter-md">
                          <h3 className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                            Explanation
                          </h3>
                          <p className="whitespace-pre-wrap font-body text-body-sm leading-relaxed text-light-on-surface">
                            {currentCard.explanation ||
                              "No explanation was provided for this card."}
                          </p>
                        </section>

                        <section className="flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant/60 bg-light-surface-container-low/60 p-gutter-md">
                          <h3 className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                            Evidence
                          </h3>
                          <p className="whitespace-pre-wrap border-l-2 border-light-primary/50 pl-gutter-sm font-body text-body-sm leading-relaxed text-light-on-surface-variant">
                            {currentCard.evidence ||
                              "No source evidence was provided for this card."}
                          </p>
                        </section>
                      </div>

                      <p className="text-center font-body text-body-sm text-light-on-surface-variant">
                        Click the card or press Space to show the question
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => goToCard(studyIndex - 1)}
                    disabled={studyIndex === 0}
                    className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      chevron_left
                    </span>
                    Previous
                  </button>

                  <button
                    type="button"
                    onClick={() => setFlipped((current) => !current)}
                    className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary transition-colors duration-state-change hover:bg-light-primary-container"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      flip
                    </span>
                    {flipped ? "Show Question" : "Show Answer"}
                  </button>

                  <button
                    type="button"
                    onClick={() => goToCard(studyIndex + 1)}
                    disabled={studyIndex >= studyCards.length - 1}
                    className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                </div>

                <section className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <h2 className="font-title text-title-md text-light-on-surface">
                        Rate your recall
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Flip the card to reveal the answer, then save how well
                        you knew it.
                      </p>
                    </div>

                    {currentCard.review_status &&
                    currentCard.review_status !== "new" ? (
                      <span className="inline-flex items-center gap-gutter-xs rounded-full bg-success-container px-gutter-sm py-gutter-xs font-label text-label-sm text-on-success-container">
                        <span
                          className="material-symbols-outlined text-title-sm"
                          aria-hidden="true"
                        >
                          cloud_done
                        </span>
                        Saved ·{" "}
                        {REVIEW_LABELS[currentCard.review_status] ??
                          currentCard.review_status}
                        {currentCard.reviewed_at
                          ? ` · ${formatReviewTime(currentCard.reviewed_at)}`
                          : ""}
                      </span>
                    ) : (
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Not reviewed yet
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-gutter-sm sm:grid-cols-3">
                    {REVIEW_OPTIONS.map((option) => {
                      const isActive =
                        currentCard.review_status === option.value;
                      const isSavingThis =
                        reviewSaving?.cardId === currentCard.id &&
                        reviewSaving?.status === option.value;

                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => void handleReview(option.value)}
                          disabled={!flipped || Boolean(reviewSaving)}
                          aria-pressed={isActive}
                          title={
                            !flipped
                              ? "Flip the card before rating."
                              : undefined
                          }
                          className={`inline-flex items-center justify-center gap-gutter-xs rounded-md border px-gutter-md py-gutter-sm font-label text-label-lg transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-50 ${
                            isActive
                              ? option.activeClass
                              : "border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container-high"
                          }`}
                        >
                          {isSavingThis ? (
                            <span
                              className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current"
                              aria-hidden="true"
                            />
                          ) : (
                            <span
                              className="material-symbols-outlined text-title-md"
                              aria-hidden="true"
                            >
                              {option.icon}
                            </span>
                          )}
                          {isSavingThis ? "Saving..." : option.label}
                        </button>
                      );
                    })}
                  </div>

                  {!flipped && (
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Flip the card to enable review ratings.
                    </p>
                  )}

                  {reviewError && (
                    <p
                      role="alert"
                      className="rounded border border-light-error/40 bg-light-error-container/30 px-gutter-md py-gutter-sm font-body text-body-sm text-light-error"
                    >
                      {reviewError}
                    </p>
                  )}
                </section>

                {activeDeck?.id && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Deck actions
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDeckPendingDelete(activeDeck);
                        setDeckDeleteError(null);
                      }}
                      className="inline-flex items-center gap-gutter-xs rounded border border-light-error/40 px-gutter-sm py-gutter-xs font-label text-label-md text-light-error transition-colors duration-state-change hover:bg-light-error-container/40"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        delete
                      </span>
                      Delete Deck
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        ) : (
          <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
            <aside className="flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm lg:col-span-4">
              <div className="flex items-start gap-gutter-sm">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded bg-light-surface-container-low text-light-primary">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    auto_awesome
                  </span>
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Generate New Deck
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Turn a processed document into study cards grounded in its
                    indexed content.
                  </p>
                </div>
              </div>

              {documentsLoading && documents.length === 0 ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-col gap-gutter-md animate-pulse"
                >
                  <div className="h-4 w-28 rounded bg-light-surface-container" />
                  <div className="h-10 w-full rounded bg-light-surface-container" />
                  <div className="h-4 w-24 rounded bg-light-surface-container" />
                  <div className="h-10 w-full rounded bg-light-surface-container" />
                  <span className="sr-only">Loading your documents...</span>
                </div>
              ) : documentsError && documents.length === 0 ? (
                <div
                  role="alert"
                  className="flex flex-col gap-gutter-sm rounded-md border border-light-error/40 bg-light-error-container/30 p-gutter-md"
                >
                  <p className="font-body text-body-sm text-light-error">
                    {documentsError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchDocuments().catch(() => {})}
                    className="inline-flex w-fit items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      refresh
                    </span>
                    Retry
                  </button>
                </div>
              ) : processedDocuments.length === 0 ? (
                <div className="flex flex-col items-center gap-gutter-sm rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low/50 p-gutter-lg text-center">
                  <span
                    className="material-symbols-outlined text-headline-md text-light-primary"
                    aria-hidden="true"
                  >
                    description
                  </span>
                  <h3 className="font-title text-title-sm text-light-on-surface">
                    No processed documents yet
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Upload a document and wait for indexing to finish before
                    generating flashcards.
                  </p>
                  <Link
                    to="/documents"
                    className="mt-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary"
                  >
                    Go to My Documents
                  </Link>
                </div>
              ) : (
                <form
                  onSubmit={handleGenerate}
                  className="flex flex-col gap-gutter-md"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="flashcard-doc-select"
                      className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                    >
                      Source Document
                    </label>
                    <Select
                      id="flashcard-doc-select"
                      value={activeDoc?.id ?? ""}
                      onChange={(event) =>
                        setSelectedDocId(event.target.value)
                      }
                      wrapperClassName="w-full"
                      className="w-full"
                      disabled={isGenerating}
                    >
                      {processedDocuments.map((document) => (
                        <option key={document.id} value={document.id}>
                          {document.name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="flashcard-count-input"
                        className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                      >
                        Number of Cards
                      </label>
                      <span className="font-body text-body-xs text-light-on-surface-variant">
                        1–30
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {CARD_COUNT_PRESETS.map((preset) => {
                        const isSelected = Number(cardCount) === preset;
                        const isRecommended =
                          preset === RECOMMENDED_CARD_COUNT;

                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCardCount(String(preset))}
                            disabled={isGenerating}
                            className={`flex flex-col items-center justify-center rounded border px-2 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              isSelected
                                ? "border-light-primary bg-light-primary/10 text-light-primary"
                                : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-light-primary/50 hover:text-light-on-surface"
                            }`}
                          >
                            <span className="font-label text-label-md font-semibold leading-tight">
                              {preset}
                            </span>
                            <span className="mt-0.5 font-body text-[11px] leading-tight opacity-85">
                              {isRecommended ? "Recommended" : "Cards"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <input
                      id="flashcard-count-input"
                      type="number"
                      min={1}
                      max={30}
                      step={1}
                      value={cardCount}
                      onChange={(event) => setCardCount(event.target.value)}
                      onBlur={() => {
                        const parsed = Number.parseInt(cardCount, 10);
                        if (Number.isNaN(parsed)) {
                          setCardCount(String(RECOMMENDED_CARD_COUNT));
                        } else {
                          setCardCount(
                            String(Math.min(30, Math.max(1, parsed))),
                          );
                        }
                      }}
                      disabled={isGenerating}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="flashcard-model-select"
                      className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                    >
                      AI Model
                    </label>
                    <Select
                      id="flashcard-model-select"
                      value={
                        ALLOWED_MODEL_IDS.includes(selectedModel)
                          ? selectedModel
                          : DEFAULT_AI_MODEL_ID
                      }
                      onChange={(event) =>
                        setSelectedModel(event.target.value)
                      }
                      wrapperClassName="w-full"
                      className="w-full"
                      disabled={isGenerating}
                    >
                      {modelOptions.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.displayName}
                          {model.id === userDefaultAiModel ? " · Default" : ""}
                          {model.installed === false ? " · Not installed" : ""}
                        </option>
                      ))}
                    </Select>

                    {selectedModelNotInstalled && !modelCheckFailed && (
                      <p className="font-body text-body-xs text-light-on-surface-variant">
                        This model is not installed in Ollama. You can still try
                        generating, or install it first.
                      </p>
                    )}

                    {(aiModelsError || ollamaAvailable === false) &&
                      !aiModelsLoading && (
                        <div className="flex flex-col gap-gutter-xs rounded-md border border-light-error/40 bg-light-error-container/30 p-gutter-sm">
                          <p className="font-body text-body-xs text-light-error">
                            {aiModelsError ||
                              "Ollama is currently unavailable. Check that it is running before generating."}
                          </p>
                          <button
                            type="button"
                            onClick={() => void refreshAiModels().catch(() => {})}
                            className="inline-flex w-fit items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface hover:border-light-primary/60"
                          >
                            <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                              refresh
                            </span>
                            Retry model check
                          </button>
                        </div>
                      )}
                  </div>

                  {generationError && (
                    <p
                      role="alert"
                      className="rounded border border-light-error/40 bg-light-error-container/30 px-gutter-md py-gutter-sm font-body text-body-sm text-light-error"
                    >
                      {generationError}
                    </p>
                  )}

                  <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant/60 pt-gutter-md">
                    <button
                      type="submit"
                      disabled={isGenerating || !activeDoc}
                      className="inline-flex w-full items-center justify-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isGenerating ? (
                        <span
                          className="h-4 w-4 animate-spin rounded-full border-2 border-light-on-primary/30 border-t-light-on-primary"
                          aria-hidden="true"
                        />
                      ) : (
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          style
                        </span>
                      )}
                      {isGenerating ? "Generating flashcards..." : "Generate Flashcards"}
                    </button>

                    {isGenerating && (
                      <div className="flex flex-col gap-gutter-xs text-center">
                        <p className="font-body text-body-xs text-light-on-surface-variant">
                          This may take a moment while the local model reads the
                          document.
                        </p>
                        <button
                          type="button"
                          onClick={() => generationAbortRef.current?.abort()}
                          className="mx-auto inline-flex items-center gap-gutter-xs rounded border border-light-error/40 px-gutter-sm py-gutter-xs font-label text-label-sm text-light-error hover:bg-light-error-container/40"
                        >
                          <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                            close
                          </span>
                          Cancel Generation
                        </button>
                      </div>
                    )}
                  </div>
                </form>
              )}
            </aside>

            <section
              aria-labelledby="flashcard-decks-heading"
              className="flex flex-col gap-gutter-md lg:col-span-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <h2
                    id="flashcard-decks-heading"
                    className="font-headline text-headline-sm text-light-on-surface"
                  >
                    Your Decks
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {decks.length === 0
                      ? "No decks saved yet."
                      : `${decks.length} deck${decks.length === 1 ? "" : "s"} saved to your account.`}
                  </p>
                </div>
              </div>

              {lastGenerated && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-success/40 bg-success-container/40 px-gutter-md py-gutter-sm"
                >
                  <p className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-on-success-container">
                    <span
                      className="material-symbols-outlined text-title-md"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    Generated {lastGenerated.count} flashcard
                    {lastGenerated.count === 1 ? "" : "s"} successfully.
                  </p>
                </div>
              )}

              {decksError && decks.length > 0 && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-light-error/40 bg-light-error-container/30 px-gutter-md py-gutter-sm"
                >
                  <p className="font-body text-body-sm text-light-error">
                    {decksError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadDecks()}
                    className="font-label text-label-md text-light-primary underline-offset-2 hover:underline"
                  >
                    Retry
                  </button>
                </div>
              )}

              {decksLoading && decks.length === 0 ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="grid grid-cols-1 gap-gutter-md xl:grid-cols-2"
                >
                  {[0, 1, 2].map((item) => (
                    <div
                      key={item}
                      className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm animate-pulse"
                    >
                      <div className="flex items-start gap-gutter-sm">
                        <div className="h-10 w-10 rounded bg-light-surface-container" />
                        <div className="flex flex-1 flex-col gap-gutter-xs">
                          <div className="h-4 w-2/3 rounded bg-light-surface-container" />
                          <div className="h-3 w-1/2 rounded bg-light-surface-container" />
                        </div>
                      </div>
                      <div className="h-3 w-1/3 rounded bg-light-surface-container" />
                      <div className="flex items-center justify-between border-t border-light-outline-variant/40 pt-gutter-md">
                        <div className="h-3 w-24 rounded bg-light-surface-container" />
                        <div className="h-8 w-28 rounded bg-light-surface-container" />
                      </div>
                    </div>
                  ))}
                  <span className="sr-only">Loading your flashcard decks...</span>
                </div>
              ) : decksError && decks.length === 0 ? (
                <div
                  role="alert"
                  className="flex flex-col items-center gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl text-center shadow-sm"
                >
                  <span
                    className="material-symbols-outlined text-headline-lg text-light-error"
                    aria-hidden="true"
                  >
                    error
                  </span>
                  <div className="flex max-w-sm flex-col gap-gutter-xs">
                    <h3 className="font-headline text-headline-sm text-light-on-surface">
                      Unable to load your decks
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {decksError}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadDecks()}
                    className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary hover:bg-light-primary-container"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      refresh
                    </span>
                    Retry
                  </button>
                </div>
              ) : decks.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
                  <span
                    className="material-symbols-outlined text-headline-lg text-light-primary"
                    aria-hidden="true"
                  >
                    style
                  </span>
                  <div className="flex max-w-sm flex-col gap-gutter-xs">
                    <h3 className="font-headline text-headline-sm text-light-on-surface">
                      No flashcards yet
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Choose a processed document and generate your first deck
                      to start studying.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-gutter-md xl:grid-cols-2">
                  {decks.map((deck) => {
                    const count = Number(deck.card_count ?? 0);
                    const documentName = getDeckDocumentName(deck, documents);
                    const modelLabel = getModelLabel(deck.model_id, aiModels);

                    return (
                      <article
                        key={deck.id}
                        className="flex flex-col justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm"
                      >
                        <div className="flex flex-col gap-gutter-md">
                          <div className="flex items-start justify-between gap-gutter-sm">
                            <div className="flex min-w-0 items-start gap-gutter-sm">
                              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded bg-light-surface-container-low text-light-primary">
                                <span
                                  className="material-symbols-outlined text-title-lg"
                                  aria-hidden="true"
                                >
                                  style
                                </span>
                              </span>
                              <div className="min-w-0">
                                <h3
                                  className="truncate font-title text-title-md text-light-on-surface"
                                  title={deck.title || "Flashcard deck"}
                                >
                                  {deck.title || "Untitled deck"}
                                </h3>
                                <p
                                  className="truncate font-body text-body-sm text-light-on-surface-variant"
                                  title={documentName}
                                >
                                  {documentName}
                                </p>
                              </div>
                            </div>

                            <span className="shrink-0 rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                              {count} card{count === 1 ? "" : "s"}
                            </span>
                          </div>

                          <dl className="grid grid-cols-1 gap-gutter-sm rounded-md border border-light-outline-variant/40 bg-light-surface-container-low/50 p-gutter-sm sm:grid-cols-2">
                            <div className="flex flex-col gap-0.5">
                              <dt className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                                Model
                              </dt>
                              <dd className="truncate font-body text-body-sm text-light-on-surface">
                                {modelLabel}
                              </dd>
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <dt className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                                Created
                              </dt>
                              <dd className="font-body text-body-sm text-light-on-surface">
                                {formatDeckDate(deck.created_at)}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-sm">
                          <span className="font-body text-body-xs text-light-on-surface-variant">
                            {deck.document_id
                              ? "Grounded in indexed document content"
                              : "Study deck"}
                          </span>

                          <div className="flex items-center gap-gutter-xs">
                            <button
                              type="button"
                              onClick={() => openDeck(deck)}
                              className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-xs font-label text-label-md text-light-on-primary transition-colors duration-state-change hover:bg-light-primary-container"
                            >
                              <span
                                className="material-symbols-outlined text-title-md"
                                aria-hidden="true"
                              >
                                school
                              </span>
                              Open / Study
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeckPendingDelete(deck);
                                setDeckDeleteError(null);
                              }}
                              disabled={deletingDeckId === deck.id}
                              className="inline-flex items-center gap-gutter-xs rounded border border-light-error/40 px-gutter-sm py-gutter-xs font-label text-label-md text-light-error transition-colors duration-state-change hover:bg-light-error-container/40 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <span
                                className="material-symbols-outlined text-title-md"
                                aria-hidden="true"
                              >
                                delete
                              </span>
                              Delete
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {deckPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-deck-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-gutter-md"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletingDeckId) {
              setDeckPendingDelete(null);
              setDeckDeleteError(null);
            }
          }}
        >
          <div className="flex w-full max-w-md flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl shadow-xl">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <h2
                  id="delete-deck-title"
                  className="font-headline text-headline-sm text-light-on-surface"
                >
                  Delete flashcard deck?
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  This permanently deletes{" "}
                  <span className="font-label text-light-on-surface">
                    {deckPendingDelete.title || "this deck"}
                  </span>{" "}
                  and all of its cards. This action cannot be undone.
                </p>
              </div>

              <button
                type="button"
                aria-label="Close delete confirmation"
                onClick={() => {
                  setDeckPendingDelete(null);
                  setDeckDeleteError(null);
                }}
                disabled={Boolean(deletingDeckId)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low disabled:opacity-50"
              >
                <span
                  className="material-symbols-outlined text-title-lg"
                  aria-hidden="true"
                >
                  close
                </span>
              </button>
            </div>

            {deckDeleteError && (
              <p
                role="alert"
                className="rounded border border-light-error/40 bg-light-error-container/30 px-gutter-md py-gutter-sm font-body text-body-sm text-light-error"
              >
                {deckDeleteError}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setDeckPendingDelete(null);
                  setDeckDeleteError(null);
                }}
                disabled={Boolean(deletingDeckId)}
                className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteDeck()}
                disabled={Boolean(deletingDeckId)}
                className="inline-flex items-center gap-gutter-xs rounded bg-light-error px-gutter-md py-gutter-sm font-label text-label-md text-light-on-error transition-colors duration-state-change hover:bg-light-error/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingDeckId ? (
                  <span
                    className="h-4 w-4 animate-spin rounded-full border-2 border-light-on-error/30 border-t-light-on-error"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    className="material-symbols-outlined text-title-md"
                    aria-hidden="true"
                  >
                    delete
                  </span>
                )}
                {deletingDeckId ? "Deleting..." : "Delete Deck"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
