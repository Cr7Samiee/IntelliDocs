// Cypress e2e support file
// Runs before every test file

import "./commands";

// Global beforeEach hook
beforeEach(() => {
  // Clear localStorage and cookies before each test
  cy.clearLocalStorage();
  cy.clearCookies();
});
