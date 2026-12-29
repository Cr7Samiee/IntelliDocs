describe("Dashboard Page", () => {
  // Note: These tests require an authenticated Clerk session.
  // Clerk auth involves external domains. Run these after signing in
  // manually, or mock the Clerk provider for automated auth testing.

  beforeEach(() => {
    cy.visit("/dashboard");
  });

  it("should redirect to login when not authenticated", () => {
    cy.url().should("include", "/login");
  });

  it("should display login page instead of dashboard content", () => {
    cy.contains(/sign in|login/i).should("exist");
  });
});

describe("Dashboard (Authenticated)", () => {
  beforeEach(() => {
    // This test requires manual sign-in first.
    // Sign in at http://localhost:5173/login, then run this test.
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");
  });

  it("should display dashboard header", () => {
    cy.contains("Dashboard").should("exist");
  });

  it("should show document statistics cards", () => {
    cy.contains(/total documents|documents/i).should("exist");
  });

  it("should have an upload button or area", () => {
    cy.contains(/upload|add document/i).should("exist");
  });

  it("should display document list or empty state", () => {
    cy.contains(/documents|no documents|empty/i).should("exist");
  });

  it("should navigate to documents page", () => {
    cy.contains(/my documents|documents/i).click();
    cy.url().should("include", "/documents");
  });

  it("should navigate to chat page", () => {
    cy.contains(/chat|ai chat/i).click();
    cy.url().should("include", "/chat");
  });

  it("should navigate to flashcards page", () => {
    cy.contains(/flashcards/i).click();
    cy.url().should("include", "/flashcards");
  });

  it("should navigate to summaries page", () => {
    cy.contains(/summaries/i).click();
    cy.url().should("include", "/summaries");
  });

  it("should navigate to settings page", () => {
    cy.contains(/settings/i).click();
    cy.url().should("include", "/settings");
  });
});
