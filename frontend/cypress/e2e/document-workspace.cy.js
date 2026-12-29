describe("Document Workspace & Chat", () => {
  // These tests require an authenticated session with at least one document.
  // Run after signing in and uploading a document manually.

  beforeEach(() => {
    cy.visit("/workspace");
  });

  it("should redirect to login when not authenticated", () => {
    cy.url().should("include", "/login");
  });

  it("should show login page instead of workspace", () => {
    cy.contains(/sign in|login/i).should("exist");
  });
});

describe("Document Workspace (Authenticated)", () => {
  beforeEach(() => {
    // Requires manual sign-in and a document uploaded via Postman or UI.
    cy.visit("/workspace");
    cy.url().should("include", "/workspace");
  });

  it("should display workspace layout", () => {
    cy.contains(/document|workspace/i).should("exist");
  });

  it("should have a chat input area", () => {
    cy.contains(/ask|question|message/i).should("exist");
  });

  it("should show document content area", () => {
    cy.contains(/content|chunks|text/i).should("exist");
  });
});
