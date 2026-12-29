// Custom Cypress commands for IntelliDocs

// Wait for page to fully load (Clerk auth to initialize)
Cypress.Commands.add("waitForClerk", () => {
  cy.wait(2000); // Give Clerk time to load
});

// Check if user is redirected to login
Cypress.Commands.add("expectLoginRedirect", () => {
  cy.url().should("include", "/login");
  cy.contains("Sign in", { timeout: 10000 }).should("exist");
});

// Check if user is on dashboard
Cypress.Commands.add("expectDashboard", () => {
  cy.url().should("include", "/dashboard");
  cy.contains("Dashboard", { timeout: 10000 }).should("exist");
});

// Check if element contains text (retry-friendly)
Cypress.Commands.add("containsText", { prevSubject: true }, (subject, text) => {
  cy.wrap(subject).should("contain.text", text);
});
