import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useWorkspace } from "../context/useWorkspace";

const cards = [
  {
    icon: "splitscreen",
    title: "Split-Screen Document Workspace",
    body: "Read your PDF on the left while chatting with AI on the right. Click any citation pill to jump directly to the highlighted source passage.",
  },
  {
    icon: "chat_spark",
    title: "Multi-Document RAG Chat",
    body: "Query a single paper or synthesize insights across your entire indexed library with pgvector semantic retrieval.",
  },
  {
    icon: "summarize",
    title: "Adjustable AI Summaries",
    body: "Generate short, medium, or detailed summaries with extracted key points and verifiable page references.",
  },
  {
    icon: "quiz",
    title: "Interactive MCQ Generator",
    body: "Turn lecture notes and technical manuals into custom multiple-choice quizzes with difficulty levels and answer explanations.",
  },
];

const steps = [
  {
    icon: "upload_file",
    title: "Upload your documents",
    body: "Drag and drop PDFs, DOCX files, Markdown, or plain text notes into your private library.",
  },
  {
    icon: "hub",
    title: "Automatic vector indexing",
    body: "IntelliDocs chunks, embeds, and indexes every page while preserving section numbers and structure.",
  },
  {
    icon: "verified",
    title: "Ask and verify sources",
    body: "Receive grounded answers with clickable page citations you can inspect side by side.",
  },
];

const audiences = [
  {
    title: "University Students",
    body: "Turn lecture slides and textbooks into study summaries and practice MCQs.",
  },
  {
    title: "Researchers",
    body: "Cross-reference findings across dozens of papers with exact page citations.",
  },
  {
    title: "Developers",
    body: "Query API specs, architecture RFCs, and compliance docs without hunting.",
  },
  {
    title: "Knowledge Teams",
    body: "Centralize onboarding handbooks and reports into one searchable workspace.",
  },
];

export default function Landing() {
  const { theme, toggleTheme } = useWorkspace();
  const [mounted, setMounted] = useState(false);

  const featuresRef = useRef(null);
  const workflowRef = useRef(null);
  const audienceRef = useRef(null);

  const scrollTo = (ref) => () => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 100);
    return () => clearTimeout(timer);
  }, []);

  const isDark = theme === "dark";

  return (
    <div className="min-h-[1024px] flex flex-col bg-light-surface transition-colors duration-500">
      {/* Top Site Navigation */}
      <header className="sticky top-0 z-20 h-16 bg-light-surface-container-lowest border-b border-light-outline-variant/60 backdrop-blur-sm transition-colors duration-500">
        <div className="max-w-[1200px] h-full mx-auto px-gutter-md sm:px-gutter-lg lg:px-page-margin flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
          <Link to="/" className="flex items-center gap-gutter-sm shrink-0 group">
            <div className="w-8 h-8 rounded bg-light-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M6 3.5C6 2.94772 6.44772 2.5 7 2.5H13.5L18.5 7.5V19.5C18.5 20.0523 18.0523 20.5 17.5 20.5H7C6.44772 20.5 6 20.0523 6 19.5V3.5Z" stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round"></path>
                <path d="M13.5 2.5V7.5H18.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round"></path>
                <path d="M9 12.5H14.5M9 16H12.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round"></path>
                <path d="M17.5 14L18.3 15.7L20 16.5L18.3 17.3L17.5 19L16.7 17.3L15 16.5L16.7 15.7L17.5 14Z" fill="#DAD7FF"></path>
              </svg>
            </div>
            <span className="font-headline text-title-md sm:text-headline-sm text-light-on-surface tracking-tight">
              IntelliDocs
            </span>
          </Link>

          <nav ariaLabel="Primary navigation" className="hidden md:flex items-center gap-gutter-lg">
            <Link
              to="#"
              onClick={scrollTo(featuresRef)}
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change"
            >
              Features
            </Link>
            <Link
              to="#"
              onClick={scrollTo(workflowRef)}
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change"
            >
              How It Works
            </Link>
            <Link
              to="#"
              onClick={scrollTo(audienceRef)}
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change"
            >
              Use Cases
            </Link>
          </nav>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="w-9 h-9 shrink-0 rounded-full border border-light-outline-variant/60 flex items-center justify-center hover:bg-light-surface-container-low transition-all duration-300"
            >
              <span className="material-symbols-outlined text-title-sm text-light-on-surface-variant">
                {isDark ? "light_mode" : "dark_mode"}
              </span>
            </button>

            <Link to="/login" className="hidden sm:flex px-gutter-md py-gutter-sm rounded text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change">
              <span className="font-label text-label-lg">Sign In</span>
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm sm:px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:-translate-y-[1px] hover:shadow-md transition-all duration-300"
            >
              <span className="font-label text-label-lg">Get Started</span>
              <span className="material-symbols-outlined hidden sm:inline text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section aria-labelledby="hero-heading" className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-lg lg:px-page-margin py-gutter-lg sm:py-gutter-xl lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg sm:gap-gutter-xl items-center">
          <div className={`lg:col-span-6 flex flex-col gap-gutter-lg ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"} transition-all duration-700 ease-out`}>
            <div className="flex flex-col gap-gutter-md">
              <span className="self-start inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant/60 text-light-primary">
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  auto_awesome
                </span>
                <span className="font-label text-label-md">RAG-Powered Document Intelligence</span>
              </span>
              <h1 id="hero-heading" className="font-display text-display-lg-mobile lg:text-display-lg text-light-on-surface text-balance">
                Turn dense documents into cited answers.
              </h1>
              <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
                Upload PDFs, research papers, and lecture notes. Ask questions,
                generate structured summaries, and create practice quizzes—every
                answer grounded in exact page citations.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-md">
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container hover:-translate-y-[1px] hover:shadow-lg transition-all duration-300"
                >
                  <span className="font-label text-label-lg">
                    Start Free Workspace
                  </span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Supports PDF, DOCX, TXT, and Markdown · No credit card required
              </p>
            </div>
          </div>

          {/* Product Preview Card */}
          <div className={`lg:col-span-6 ${mounted ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-6 scale-95"} transition-all duration-700 ease-out`}>
            <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-lg shadow-sm overflow-hidden group">
              <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant/60 bg-light-surface-container-low/60 flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs min-w-0 group-hover:-translate-y-[1px] transition-transform duration-300">
                  <span className="material-symbols-outlined text-title-md text-light-primary shrink-0" aria-hidden="true">
                    picture_as_pdf
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface truncate">
                    Enterprise_RAG_Architecture_v2.pdf
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" aria-hidden="true"></span>
                  <span className="font-label text-label-md">Indexed</span>
                </span>
              </div>

              <div className="p-gutter-lg flex flex-col gap-gutter-md bg-light-surface-container/40">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded p-gutter-md flex flex-col gap-gutter-sm group-hover:border-light-primary/50 transition-colors duration-300">
                    <span className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                      Page 4 · Section 2.1
                    </span>
                    <p className="font-body text-body-sm text-light-on-surface text-pretty rounded bg-light-surface-container-low border-l-2 border-light-primary p-gutter-sm">
                      Supervised learning is a machine learning approach where models learn from labeled training data to align query-passage vectors.
                    </p>
                  </div>

                  <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded p-gutter-md flex flex-col justify-between gap-gutter-sm group-hover:border-light-primary/50 transition-colors duration-300">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm text-light-primary uppercase tracking-wider">
                        AI Answer
                      </span>
                      <p className="font-body text-body-sm text-light-on-surface text-pretty">
                        Fine-tuning on labeled query-passage pairs boosts top-5 retrieval recall by 18.4% over zero-shot baselines.
                      </p>
                    </div>
                    <span className="self-start inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-primary/40 text-light-primary max-w-full">
                      <span className="material-symbols-outlined text-title-sm shrink-0" aria-hidden="true">
                        menu_book
                      </span>
                      <span className="font-label text-label-md truncate">
                        Source: Page 4, Section 2.1
                      </span>
                    </span>
                  </div>
                </div>

                <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm group-hover:border-light-primary transition-colors duration-300">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Ask a follow-up question about this document...
                  </span>
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-primary text-light-on-primary shrink-0" aria-hidden="true">
                    <span className="material-symbols-outlined text-title-sm animate-bounce">
                      arrow_upward
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" ref={featuresRef} aria-labelledby="features-heading" className="border-t border-light-outline-variant/50 bg-light-surface-container-lowest py-gutter-lg sm:py-gutter-xl lg:py-20">
          <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-lg lg:px-page-margin flex flex-col gap-gutter-xl">
            <div className={`flex flex-col gap-gutter-xs max-w-xl ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"} transition-all duration-600 ease-out`}>
              <h2 id="features-heading" className="font-headline text-headline-lg text-light-on-surface">
                Built for deep document work
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Everything you need to read faster, verify claims, and retain knowledge from complex files.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
              {cards.map((card, index) => (
                <article
                  key={card.icon}
                  className={`h-full bg-light-surface border border-light-outline-variant/60 rounded-md p-gutter-lg flex flex-col gap-gutter-md group relative overflow-hidden ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"} transition-all duration-600 ease-out`}
                  style={{ transitionDelay: `${index * 100}ms` }}
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-light-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                  <div className="relative z-10 flex items-start gap-gutter-md">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-surface-container-low text-light-primary group-hover:scale-110 transition-transform duration-300 shrink-0">
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        {card.icon}
                      </span>
                    </span>
                    <div className="flex flex-col gap-gutter-xs">
                      <h3 className="font-title text-title-md text-light-on-surface group-hover:text-light-primary transition-colors duration-300">
                        {card.title}
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant text-pretty leading-relaxed">
                        {card.body}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="workflow" ref={workflowRef} aria-labelledby="workflow-heading" className="border-t border-light-outline-variant/50 py-gutter-lg sm:py-gutter-xl lg:py-20">
          <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-lg lg:px-page-margin flex flex-col gap-gutter-xl">
            <div className={`flex flex-col gap-gutter-xs max-w-xl ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"} transition-all duration-600 ease-out`}>
              <h2 id="workflow-heading" className="font-headline text-headline-lg text-light-on-surface">
                From upload to cited insight in seconds
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                A streamlined RAG pipeline built for accuracy and speed.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {steps.map((step, index) => (
                <div
                  key={step.icon}
                  className={`h-full bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-sm group relative overflow-hidden ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"} transition-all duration-600 ease-out`}
                  style={{ transitionDelay: `${index * 100}ms` }}
                >
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent to-light-primary/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                  <div className="relative z-10 flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-low text-light-primary group-hover:scale-110 transition-transform duration-300 shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      {step.icon}
                    </span>
                  </div>
                  <h3 className="font-title text-title-md text-light-on-surface group-hover:text-light-primary transition-colors duration-300">
                    {step.title}
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-variant text-pretty leading-relaxed">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Audience / Use Cases Section */}
        <section id="audience" ref={audienceRef} aria-labelledby="audience-heading" className="border-t border-light-outline-variant/50 bg-light-surface-container-lowest py-gutter-lg sm:py-gutter-xl lg:py-20">
          <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-lg lg:px-page-margin flex flex-col gap-gutter-lg">
            <h2 id="audience-heading" className={`font-headline text-headline-lg text-light-on-surface ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"} transition-all duration-600 ease-out`}>
              Designed for anyone working with large documents
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              {audiences.map((aud, index) => (
                <div
                  key={aud.title}
                  className={`p-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface flex flex-col gap-gutter-xs group ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"} transition-all duration-500 ease-out`}
                  style={{ transitionDelay: `${index * 80}ms` }}
                >
                  <span className="font-title text-title-md text-light-on-surface group-hover:text-light-primary transition-colors duration-300">
                    {aud.title}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                    {aud.body}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className={`border-t border-light-outline-variant/60 bg-light-surface py-gutter-lg sm:py-gutter-xl mt-auto ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"} transition-all duration-500 ease-out`}>
        <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-lg lg:px-page-margin flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="font-headline text-title-md text-light-on-surface">
              IntelliDocs
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              © 2026 IntelliDocs. All rights reserved.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <Link to="/dashboard" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change">
              Dashboard
            </Link>
            <Link to="/documents" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change">
              My Documents
            </Link>
            <Link to="/chat" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change">
              AI Chat
            </Link>
            <Link to="/login" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change">
              Sign In
            </Link>
            <Link to="/signup" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change">
              Sign Up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
