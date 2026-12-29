describe("IntelliDocs Landing Page", () => {
  beforeEach(() => {
    cy.visit("/");
  });

  it("should load the landing page successfully", () => {
    cy.url().should("include", "/");
    cy.contains("IntelliDocs").should("exist");
  });

  it("should display hero section with project title", () => {
    cy.contains("IntelliDocs").should("be.visible");
    cy.contains(/document|assistant|ai/i).should("exist");
  });

  it("should have navigation links", () => {
    cy.contains("Login").should("exist");
    cy.contains("Sign up").should("exist");
  });

  it("should navigate to login page when clicking login link", () => {
    cy.contains("Login").click();
    cy.url().should("include", "/login");
  });

  it("should navigate to signup page when clicking signup link", () => {
    cy.contains("Sign up").click();
    cy.url().should("include", "/signup");
  });
});
