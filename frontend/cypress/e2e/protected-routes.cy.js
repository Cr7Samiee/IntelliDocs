describe("Protected Routes (Unauthenticated Access)", () => {
  const protectedRoutes = [
    "/dashboard",
    "/documents",
    "/workspace",
    "/chat",
    "/summaries",
    "/mcqs",
    "/flashcards",
    "/settings",
  ];

  protectedRoutes.forEach((route) => {
    it(`should redirect ${route} to login when not authenticated`, () => {
      cy.visit(route);
      // Should redirect to login page
      cy.url().should("include", "/login");
    });
  });

  it("should redirect unknown routes to login", () => {
    cy.visit("/non-existent-page");
    cy.url().should("include", "/login");
  });
});
