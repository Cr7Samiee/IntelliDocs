
import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait


def test_password_strength():

    # 1. Launch Chrome browser
    driver = webdriver.Chrome()
    wait = WebDriverWait(driver, 10)

    try:
        print("\nOpening IntelliDocs Signup Page...")

        # 2. Open signup page
        driver.get("http://localhost:5173/signup")
        time.sleep(3)

        print("Signup page opened successfully!")

        # 3. Locate password field
        password = driver.find_element(
            By.CSS_SELECTOR,
            '[data-testid="password-input"]'
        )

        # 4. Locate password strength indicator
        strength = driver.find_element(
            By.CSS_SELECTOR,
            '[data-testid="password-strength"]'
        )

        # 5. Test weak password
        print("\nTesting weak password...")

        password.send_keys("hello")
        time.sleep(2)

        wait.until(
            lambda d: strength.get_attribute("data-strength") == "Weak"
        )

        assert strength.get_attribute("data-strength") == "Weak"

        print("PASS: Weak password detected!")

        time.sleep(2)

        # 6. Clear password field
        print("\nClearing password field...")

        password.clear()
        time.sleep(2)

        # 7. Test strong password
        print("\nTesting strong password...")

        password.send_keys("Hello@123")
        time.sleep(2)

        wait.until(
            lambda d: strength.get_attribute("data-strength") == "Strong"
        )

        assert strength.get_attribute("data-strength") == "Strong"

        print("PASS: Strong password detected!")

        time.sleep(3)

        print("\nAll password strength tests completed!")

    finally:
        # 8. Close browser
        print("\nClosing Chrome browser...")
        time.sleep(2)
        driver.quit()
