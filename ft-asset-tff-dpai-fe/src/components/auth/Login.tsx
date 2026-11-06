/**
 * Login Page Component
 * New login page based on Figma design with IBM Design System
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Login.scss";
import {
  Button,
  Checkbox,
  InlineLoading,
  InlineNotification,
  Link,
  PasswordInput,
  Select,
  SelectItem,
  TextInput,
  Toggletip,
  ToggletipButton,
  ToggletipContent,
} from "@carbon/react";
import { ArrowRight, Information } from "@carbon/icons-react";
import IllustrationSvg from "../../assets/images/illustration.svg";
import authService from "../../services/authService";
import { useDispatch, useSelector } from "react-redux";
import { mainActions } from "../../features/mainSlice";
import type { StateType } from "../../types/globalTypes";

interface FormErrors {
  email?: string;
  password?: string;
}

const REMEMBER_ME_KEY = "login_remember_me";
const REMEMBERED_EMAIL_KEY = "login_remembered_email";

const Login = () => {
  const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? "";
  const savedRememberMe = localStorage.getItem(REMEMBER_ME_KEY) === "true";

  const [formData, setFormData] = useState({
    email: savedEmail,
    password: "",
  });
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [apiError, setApiError] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(savedRememberMe);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [selectedOption, setSelectedOption] = useState<string>("IBMid");
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const isAuthenticated = useSelector(
    (state: StateType) => state.main.isAuthenticated,
  );

  useEffect(() => {
    // Check if user is already authenticated
    const checkAuth = async () => {
      try {
        const response = await authService.getCurrentUser();
        if (response?.user) {
          dispatch(
            mainActions.setAuthStatus({
              isAuthenticated: true,
              user: response.user,
            }),
          );
          navigate("/forecastinsights");
        }
      } catch {
        // User not authenticated, stay on login page
      }
    };

    checkAuth();
  }, [dispatch, navigate]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/forecastinsights");
    }
  }, [isAuthenticated, navigate]);

  const validate = (): FormErrors => {
    const errors: FormErrors = {};

    if (!formData.email?.trim()) {
      errors.email = "Username is required";
    }

    if (formData.email?.trim() && !emailRegex.test(formData.email?.trim())) {
      errors.email = "Invalid email format";
    }

    if (selectedOption === "Other" && !formData.password?.trim()) {
      errors.password = "Password is required";
    }

    return errors;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });

    // Remove error while typing
    setFormErrors({
      ...formErrors,
      [e.target.name]: "",
    });
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    //Validate form
    const errors = validate();

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setIsLoading(true);

    // Persist or clear remembered email based on checkbox
    if (rememberMe) {
      localStorage.setItem(REMEMBER_ME_KEY, "true");
      localStorage.setItem(REMEMBERED_EMAIL_KEY, formData.email.trim());
    } else {
      localStorage.removeItem(REMEMBER_ME_KEY);
      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }

    //For prod
    if (import.meta.env.PROD) {
      if (selectedOption !== "Other") {
        handleSSOLogin();
      } else {
        handleNonSSOLogin();
      }
    }
    //For dev
    else {
      dispatch(
        mainActions.setAuthStatus({
          isAuthenticated: true,
          user: { email: formData.email, name: "Demo User", uid: "12345" },
        }),
      );
      navigate("/forecastinsights");
    }
  };

  // SSO — window.location.href set inside login(), page navigates away natively
  const handleSSOLogin = () => {
    authService.login(formData.email);
  };

  // Non-SSO — POST, BE returns 200 + redirect_url on success or error message on failure
  const handleNonSSOLogin = async () => {
    setApiError("");
    try {
      await authService.nonSSOlogin(formData.email, formData.password);
    } catch (error: any) {
      const message =
        error?.detail || error?.message || "Invalid email or password.";
      setApiError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-new-page">
      {/* Main Content */}
      <div className="login-new-grid">
        {/* Left Panel - Login Form */}
        <div className="login-new-left">
          <div className="login-new-form-container">
            <h1 className="login-new-title">
              Login to IBM Touchless Forecasting for Finance
            </h1>
            <hr className="login-title-separator" />

            <form className="login-new-form" onSubmit={handleSubmit}>
              {/* Sign in with dropdown */}
              <div className="form-field">
                <Select
                  id="login-option"
                  labelText="Sign in with"
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                    setSelectedOption(e.target.value)
                  }
                  defaultValue="IBMid"
                  size="lg"
                >
                  <SelectItem value="IBMid" text="IBMid" />
                  <SelectItem value="Other" text="Other" />
                </Select>
              </div>
              {/* Username field */}
              <div className="form-field">
                <TextInput
                  id="username"
                  type="text"
                  name="email"
                  labelText="Username"
                  placeholder="username@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  disabled={isLoading}
                  size="lg"
                  invalid={!!formErrors.email}
                  invalidText={formErrors.email}
                />
              </div>
              {/* Password field - shown for "Other" option */}
              {selectedOption === "Other" && (
                <div className="form-field">
                  <PasswordInput
                    id="password"
                    name="password"
                    labelText="Password"
                    placeholder="Enter your password"
                    value={formData.password}
                    onChange={handleChange}
                    disabled={isLoading}
                    size="lg"
                    invalid={!!formErrors.password}
                    invalidText={formErrors.password}
                  />
                </div>
              )}
              {/* API error notification */}
              {apiError && (
                <InlineNotification
                  kind="error"
                  title="Invalid email or password"
                  subtitle={undefined}
                  lowContrast
                  hideCloseButton={false}
                  onCloseButtonClick={() => setApiError("")}
                />
              )}
              {/* Login button */}
              <Button
                type="submit"
                size="lg"
                disabled={isLoading}
                className="login-new-button"
                renderIcon={ArrowRight}
              >
                <div className="loader-div">
                  {isLoading && <InlineLoading />}
                  {isLoading
                    ? "Logging in..."
                    : selectedOption === "Other"
                      ? "Log in"
                      : "Continue"}
                </div>
              </Button>
              {/* Remember me checkbox */}
              <div className="form-field checkbox-field">
                <div className="remember-me-row">
                  <Checkbox
                    id="remember-me"
                    labelText="Remember me"
                    checked={rememberMe}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setRememberMe(e.target.checked)
                    }
                  />
                  <Toggletip align="right">
                    <ToggletipButton label="More information">
                      <Information size={16} />
                    </ToggletipButton>
                    <ToggletipContent>
                      <p>
                        You can opt to have your IBMid remembered the next time
                        you access our website by checking the &quot;Remember
                        Me&quot; box. If you do not wish to have your IBMid
                        remembered the next time you access our website, leave
                        the &quot;Remember Me&quot; box unchecked.
                      </p>
                    </ToggletipContent>
                  </Toggletip>
                </div>
              </div>
              {/* Separator line */}
              <hr className="login-forgot-separator" />

              {/* Forgot IBMid link */}
              <div className="forgot-div">
                Forgot ID?
                <Link href="#" className="login-forgot-link" size="md">
                  Contact the appropriate help desk service listed here
                </Link>
              </div>
            </form>
          </div>
        </div>

        {/* Right Panel - Illustration */}
        <div className="login-new-right">
          <img
            src={IllustrationSvg}
            alt="Data visualization illustration"
            className="illustration"
          />
        </div>
      </div>

      {/* Footer */}
      <footer className="login-new-footer">
        <div className="outer-div">
          <div className="inner-div">
            <div className="footer-links">
              <a
                href="https://www.ibm.com/contact/us/en/"
                className="footer-link"
              >
                Contact
              </a>
              <a
                href="https://www.ibm.com/privacy/us/en/"
                className="footer-link"
              >
                Privacy
              </a>
              <a
                href="https://www.ibm.com/legal/us/en/"
                className="footer-link"
              >
                Terms of use
              </a>
              <a
                href="https://www.ibm.com/accessibility/us/en/"
                className="footer-link"
              >
                Accessibility
              </a>
            </div>

            <hr className="footer-separator" />

            <div className="footer-powered">Powered by IBM Security Verify</div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Login;
