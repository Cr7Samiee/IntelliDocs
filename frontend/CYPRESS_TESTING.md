# 🔄 Cypress E2E Testing — IntelliDocs Frontend

This directory contains Cypress end-to-end tests for the IntelliDocs React frontend.

## 📁 Test Files

| File | What it tests |
|------|-------------|
| `cypress/e2e/landing.cy.js` | Landing page — public, no auth needed |
| `cypress/e2e/auth.cy.js` | Login & Signup pages — form rendering and validation |
| `cypress/e2e/protected-routes.cy.js` | Protected routes redirect to login when unauthenticated |
| `cypress/e2e/dashboard.cy.js` | Dashboard UI (requires auth) |
| `cypress/e2e/document-workspace.cy.js` | Document workspace & chat (requires auth + document) |

## 🚀 How to Run

### Prerequisites

1. **Backend running** on `http://localhost:8000`
2. **Frontend running** on `http://localhost:5173`

### Option A: Run Cypress in interactive mode (GUI)

```bash
cd frontend
npm run cypress:open
```

This opens the Cypress Test Runner where you can select and run individual test files.

### Option B: Run headless (CI/CD friendly)

```bash
cd frontend
npm run cypress:run
```

Runs all tests in Electron headless mode.

### Option C: Start dev server + run tests automatically

```bash
cd frontend
npm run test:e2e
```

Starts Vite dev server, waits for `localhost:5173`, then runs Cypress tests.

## 🧪 What's Tested

### ✅ Public Tests (No Auth Required)

These run automatically without signing in:

1. **Landing page** — loads, shows title, nav links work
2. **Login page** — renders email/password fields
3. **Signup page** — renders form, password strength meter works
4. **Protected routes** — `/dashboard`, `/documents`, `/chat`, etc. redirect to `/login`

### ⚠️ Auth-Required Tests (Need Manual Sign-In First)

These tests check UI elements but **require you to sign in manually first**:

1. Sign in at `http://localhost:5173/login` using your Clerk account
2. Then run the Dashboard or Document Workspace tests
3. The tests verify UI elements render correctly

**Why manual sign-in?** Clerk authentication redirects to external Clerk domains (hosted sign-in pages), which makes fully automated auth testing complex. For a resume/demo, the public route tests + manual auth UI tests are sufficient.

## 📝 Adding New Tests

1. Create a new file in `cypress/e2e/` (e.g., `flashcards.cy.js`)
2. Follow the existing pattern: `describe()` → `it()` blocks
3. Use `cy.visit()`, `cy.get()`, `cy.contains()`, `cy.click()`
4. Use custom commands from `cypress/support/commands.js`

### Example New Test

```javascript
describe("Flashcards Page", () => {
  it("should display flashcards after generation", () => {
    cy.visit("/flashcards");
    cy.contains("Generate Flashcards").click();
    cy.contains(/front|back|card/i).should("exist");
  });
});
```

## 🛠 Troubleshooting

| Issue | Fix |
|-------|-----|
| `ECONNREFUSED` | Make sure frontend dev server is running (`npm run dev`) |
| Tests timeout | Increase `defaultCommandTimeout` in `cypress.config.js` |
| Clerk redirects | Sign in manually first, then run auth-required tests |
| Element not found | Use `cy.contains()` instead of CSS selectors; add `data-testid` to components |

## 🔗 Related

- **Postman tests** — `../backend/IntelliDocs.postman_collection.json` (backend API)
- **Backend pytest** — `../backend/tests/` (Python unit tests)
