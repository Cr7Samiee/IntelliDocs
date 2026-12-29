describe("Authentication Pages", () => {
  it("should load the login page", () => {
    cy.visit("/login");
    cy.url().should("include", "/login");
    cy.contains(/sign in|login/i).should("exist");
    cy.get("input[type='email']").should("exist");
    cy.get("input[type='password']").should("exist");
  });

  it("should load the signup page", () => {
    cy.visit("/signup");
    cy.url().should("include", "/signup");
    cy.contains(/sign up|create account/i).should("exist");
    cy.get('input[name="email_address"], input[type="email"]').should("exist");
    cy.get('input[name="password"], input[type="password"]').should("exist");
  });

  it("should show password strength requirements on signup", () => {
    cy.visit("/signup");
    cy.contains(/password/i).should("exist");
    // Type in password field to trigger strength meter
    cy.get('input[name="password"], input[type="password"]')
      .first()
      .type("Test123!");
    cy.contains(/weak|medium|strong|characters/i).should("exist");
  });

  it("should show validation errors on empty form submission", () => {
    cy.visit("/signup");
    cy.contains("Sign up").click();
    cy.contains(/required|please fill|invalid/i).should("exist");
  });
});
