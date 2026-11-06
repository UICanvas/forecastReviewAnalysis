import {
  Header,
  HeaderGlobalAction,
  HeaderGlobalBar,
  HeaderMenuButton,
  HeaderName,
  HeaderPanel,
  SideNav,
  SideNavItems,
  Switcher,
  SwitcherDivider,
  SwitcherItem,
  Toggle,
  SideNavLink,
  Tooltip,
} from "@carbon/react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import "./Layout.scss";
import { useContext, useEffect, useState, useRef } from "react";
import {
  Close,
  Information,
  UserAvatar,
  Home,
  ChartComboStacked,
  IbmWatsonDiscovery,
  DocumentAdd,
  AiLaunch,
  Notification,
  TextLinkAnalysis,
  SettingsAdjust,
} from "@carbon/icons-react";
import { ThemeContext } from "../../contexts/ThemeContext";
import Logo from "../../assets/ibm-logo.png";
import LogoWhite from "../../assets/ibm-logo-white.png";

import { useDispatch, useSelector } from "react-redux";
import { mainActions } from "../../features/mainSlice";
import InfoModal from "../modals/InfoModal/InfoModal";
import type { ForecastInformation, StateType } from "../../types/globalTypes";
import { forecastInsightsActions } from "../../features/forecastInsightsSlice";
import MessageToast from "../../shared/MessageToast";
import { uiActions } from "../../features/uiSlice";
import ChatBotCarbon from "../revenue-baseline/chatbot/ChatBotCarbon";
import type { ChatInstance } from "@carbon/ai-chat";
import { NotificationsPanel } from "@carbon/ibm-products";

const Layout = () => {
  const themeContext = useContext<any>(ThemeContext);
  const isAuthenticated = useSelector(
    (state: StateType) => state.main.isAuthenticated,
  );
  const user = useSelector((state: StateType) => state.main.user);
  const summary = useSelector(
    (state: StateType) => state.forecastInsights.summary,
  );
  const forecastInfo = useSelector(
    (state: StateType) => state.forecastInsights.forecastInformation,
  ) as ForecastInformation;
  const [isSideNavExpanded, setIsSideNavExpanded] = useState<boolean>(false);
  const [isLeftSideNavExpanded, setIsLeftSideNavExpanded] =
    useState<boolean>(false);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const location = useLocation();
  const [showInfoModal, setShowInfoModal] = useState<boolean>(false);
  const toastType = useSelector(
    (state: StateType) => state.ui.toast?.toastType,
  );
  const toastMessage = useSelector(
    (state: StateType) => state.ui.toast?.toastMessage,
  );

  // Global Chat State - Control chat visibility
  const openChatSection = useSelector(
    (state: StateType) => state.ui.openChatSection,
  );
  const chatInstanceRef = useRef<ChatInstance | null>(null);
  // Pending intent: set to true when openChat() is called before the instance is ready.
  // Consumed by handleChatInstanceReady() the moment the instance becomes available.
  const pendingChangeViewRef = useRef<boolean>(false);
  const [selectedConv, setSelectedConv] = useState<any>(null);

  const [openNotificationPanel, setOpenNotificationPanel] =
    useState<boolean>(false);
  const notificationData = [
    {
      description: "LogRhythm is failing to connect, check timeout.",
      id: "59d0584e-32d1-4b3e-889c-cc4973953259",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-31T18:30:00.000Z"),
      title: "LogRhythm connection failure",
      type: "error",
      unread: false,
    },
    {
      description: "Unable to communicate with LogDNA.",
      id: "aae04903-c358-4b3b-8a4d-5ef5081fdabd",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2026-06-01T10:01:26.046Z"),
      title: "LogDNA cannot be reached.",
      type: "error",
      unread: false,
    },
    {
      description: "Email classification was exported successfully.",
      id: "ed8ddb07-17d4-4c47-b536-44e1611b082f",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-31T18:19:00.000Z"),
      title: "System alert",
      type: "warning",
      unread: false,
    },
    {
      description: "Successfully connected cartridge",
      id: "28d2bc29-54c8-4abf-b8f7-567e74dbcb61",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-31T16:30:00.000Z"),
      title: "IBM Cloud Pak for Automation Success",
      type: "success",
      unread: false,
    },
    {
      description: "App connection succeeded",
      id: "364070bd-26e7-4065-b21e-0f0a1ad7fc7e",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-30T18:30:00.000Z"),
      title: "Successfully connected LogDNA",
      type: "success",
      unread: false,
    },
    {
      description: "Allocated app memory low",
      id: "b7a89a17-068e-4ce3-b972-519a861b90b8",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cloud Foundry app memory",
      type: "warning",
      unread: false,
    },
    {
      id: "ee3cb139-132d-4884-acc3-109d6696ac78",
      link: {
        text: "View logs",
        url: "https://www.carbondesignsystem.com",
      },
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Logs are now being monitored",
      type: "informational",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "a8ec785d-df49-47dd-b8e9-3062d9be07d2",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "1fa40d1b-ce63-427f-8a5e-d9042ffd2461",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "76f9a82e-3ec4-4efd-a50b-71f7867cb543",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "5566239b-7728-4ef6-baf6-16dc2c360d61",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "89d8a1a0-e797-408b-aa98-1b2240d45ea5",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "3bae5e93-a4ec-41f9-9b06-8efc525407fd",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "b3b5eab8-5279-4fa3-9c9e-2ee80e77feb0",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "fc34a716-0e3d-47a4-8f0e-77e87ca5ee5a",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
    {
      description:
        "Not able to establish connection with provided cluster. Please check your logs and memory allocation to resolve this issue further.",
      id: "f64dffe2-c194-491e-bc66-dd8cc73b9df9",
      onNotificationClick: function Hve() {},
      timestamp: new Date("2025-12-29T18:30:00.000Z"),
      title: "Cluster unreachable",
      type: "error",
      unread: false,
    },
  ];
  // Chat panel resize state
  const INITIAL_CHAT_WIDTH = 400;
  const [chatPanelWidth, setChatPanelWidth] =
    useState<number>(INITIAL_CHAT_WIDTH);
  const [isDraggingChat, setIsDraggingChat] = useState<boolean>(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const [isDesktopView, setIsDesktopView] = useState<boolean>(
    window.innerWidth >= 1056,
  );

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/login");
    } else {
      dispatch(forecastInsightsActions.getForecastInformation());
    }
  }, [isAuthenticated]);

  // Track window resize for desktop/mobile view and clamp chat panel width
  useEffect(() => {
    const handleResize = () => {
      setIsDesktopView(window.innerWidth >= 1056);
      // Clamp the chat panel width within [INITIAL_CHAT_WIDTH, 50% of viewport].
      // Enforcing the minimum ensures the panel is not left compressed after
      // DevTools (or any docked panel) is closed and the viewport widens again.
      setChatPanelWidth((prev) =>
        Math.min(Math.max(prev, INITIAL_CHAT_WIDTH), window.innerWidth * 0.5),
      );
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const openLeftSideNav = () => {
    setIsLeftSideNavExpanded(!isLeftSideNavExpanded);
  };

  const expandSideNav = (): void => {
    setIsSideNavExpanded(!isSideNavExpanded);
  };

  const handleNavigate = (option: string): void => {
    navigate(option);
    setIsSideNavExpanded(!isSideNavExpanded);
  };

  const logOut = (): void => {
    dispatch(mainActions.logout());
    setIsSideNavExpanded(!isSideNavExpanded);
  };

  // Tracks whether the workspace is currently maximized (full-app overlay).
  // Used to hide the chat resize handle while the workspace is in front.
  const [isWorkspaceMaximized, setIsWorkspaceMaximized] =
    useState<boolean>(false);

  // The workspace expands as a fixed overlay via WorkspaceExample — the chat
  // panel width never changes on maximize/restore.
  const handleWorkspaceMaximizeToggle = (isMaximized: boolean) => {
    setIsWorkspaceMaximized(isMaximized);
  };

  // Open chat - First show component, then open chat window
  const openChat = (): void => {
    // // Reset panel width to initial size every time chat is opened
    // setChatPanelWidth(INITIAL_CHAT_WIDTH);

    dispatch(uiActions.openChatSection());

    // If the instance is already available (chat was opened before), call immediately.
    // Otherwise store intent — handleChatInstanceReady will call changeView when ready.
    if (chatInstanceRef.current) {
      chatInstanceRef.current.changeView({
        launcher: false,
        mainWindow: true,
      });
    } else {
      pendingChangeViewRef.current = true;
    }
  };

  const closeChat = (): void => {
    dispatch(uiActions.closeChatSection());
    // Clear the maximized state so it resets correctly on next open
    setIsWorkspaceMaximized(false);
  };

  // Callback to receive chat instance from ChatBotCarbon.
  // Called from onBeforeRender — instance is fully initialised at this point.
  const handleChatInstanceReady = (instance: ChatInstance) => {
    chatInstanceRef.current = instance;

    if (pendingChangeViewRef.current) {
      // openChat() was called before the instance was ready — fulfil the intent now.
      pendingChangeViewRef.current = false;
      instance.changeView({ launcher: false, mainWindow: true });
      return;
    }

    // If chat was open before a page refresh, restore the open state.
    if (openChatSection) {
      instance.changeView({ launcher: false, mainWindow: true });
    }
  };

  // Chat panel resize handlers - Only active above 1055px
  const handleChatMouseDown = (e: React.MouseEvent) => {
    if (window.innerWidth <= 1055) {
      return;
    }
    e.preventDefault();
    setIsDraggingChat(true);
  };

  const handleChatTouchStart = (e: React.TouchEvent) => {
    if (window.innerWidth <= 1055) {
      return;
    }
    e.preventDefault();
    setIsDraggingChat(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingChat) return;

      e.preventDefault();
      const newWidth = window.innerWidth - e.clientX;

      // Set min and max width constraints (INITIAL_CHAT_WIDTH min, 50% of screen max)
      if (
        newWidth >= INITIAL_CHAT_WIDTH &&
        newWidth <= window.innerWidth * 0.5
      ) {
        setChatPanelWidth(newWidth);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isDraggingChat) return;

      e.preventDefault();
      const touch = e.touches[0];
      const newWidth = window.innerWidth - touch.clientX;

      // Set min and max width constraints (INITIAL_CHAT_WIDTH min, 50% of screen max)
      if (
        newWidth >= INITIAL_CHAT_WIDTH &&
        newWidth <= window.innerWidth * 0.5
      ) {
        setChatPanelWidth(newWidth);
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      e.preventDefault();
      setIsDraggingChat(false);
      document.body.classList.remove("dragging-chat-resize");
      document.body.style.cursor = "";
    };

    const handleTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      setIsDraggingChat(false);
      document.body.classList.remove("dragging-chat-resize");
      document.body.style.cursor = "";
    };

    if (isDraggingChat) {
      document.body.classList.add("dragging-chat-resize");
      document.body.style.cursor = "col-resize";
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.addEventListener("touchmove", handleTouchMove, {
        passive: false,
      });
      document.addEventListener("touchend", handleTouchEnd);
    }

    return () => {
      document.body.classList.remove("dragging-chat-resize");
      document.body.style.cursor = "";
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("touchend", handleTouchEnd);
    };
  }, [isDraggingChat]);

  const redirectToHome = () => {
    navigate("/forecastinsights");
  };

  return (
    <>
      <div className="header-component">
        <Header
          aria-label="IBM Platform Name"
          className={
            location.pathname === "/login" || location.pathname === "/"
              ? "login-header"
              : ""
          }
        >
          {!isAuthenticated && (
            <HeaderName href="#" className="header-icon">
              {themeContext.theme == "dark" ? (
                <img src={LogoWhite} />
              ) : (
                <img src={Logo} />
              )}
            </HeaderName>
          )}

          {/* Left side nav button */}
          {isAuthenticated && (
            <HeaderMenuButton
              aria-label={isLeftSideNavExpanded ? "Close menu" : "Open menu"}
              onClick={openLeftSideNav}
              isActive={isLeftSideNavExpanded}
              aria-expanded={isLeftSideNavExpanded}
              isCollapsible={true}
            />
          )}

          {isAuthenticated && (
            <HeaderName href="#" prefix="IBM" onClick={redirectToHome}>
              Touchless Forecasting for Finance
            </HeaderName>
          )}

          <HeaderGlobalBar>
            {isAuthenticated && (
              <>
                {forecastInfo && (
                  <>
                    {summary?.forecast_period && (
                      <div className="timeline-div">
                        {summary?.forecast_period}
                      </div>
                    )}

                    {!openNotificationPanel ? (
                      <HeaderGlobalAction
                        aria-label="Notifications"
                        onClick={() => setOpenNotificationPanel(true)}
                      >
                        <div className="notification-icon-wrapper">
                          <Notification size={20} />
                          <span className="notification-badge" />
                        </div>
                      </HeaderGlobalAction>
                    ) : (
                      <HeaderGlobalAction
                        aria-label="Close Notifications"
                        onClick={() => setOpenNotificationPanel(false)}
                      >
                        <Close size={20} />
                      </HeaderGlobalAction>
                    )}

                    <HeaderGlobalAction
                      aria-label="About"
                      onClick={() => setShowInfoModal(true)}
                      tooltipAlignment="end"
                    >
                      <Information size={20} />
                    </HeaderGlobalAction>
                  </>
                )}

                {/* AI Chat Launcher Button */}
                <HeaderGlobalAction
                  aria-label={
                    openChatSection ? "Close AI Chat" : "Open AI Chat"
                  }
                  onClick={openChatSection ? closeChat : openChat}
                  isActive={openChatSection}
                  tooltipAlignment="end"
                >
                  <AiLaunch size={20} />
                </HeaderGlobalAction>

                {isSideNavExpanded ? (
                  <HeaderGlobalAction
                    aria-label="Close"
                    aria-expanded={isSideNavExpanded}
                    isActive={isSideNavExpanded}
                    onClick={expandSideNav}
                    tooltipAlignment="end"
                  >
                    <Close />
                  </HeaderGlobalAction>
                ) : (
                  <HeaderGlobalAction
                    aria-label="User Profile"
                    aria-expanded={isSideNavExpanded}
                    isActive={isSideNavExpanded}
                    onClick={expandSideNav}
                    tooltipAlignment="end"
                  >
                    <div className="name-circle">
                      {user?.name
                        ? user.name
                            .split(" ")[0]
                            .substring(0, 1)
                            .toUpperCase() +
                          (user.name.split(" ")[1] ?? "")
                            .substring(0, 1)
                            .toUpperCase()
                        : "DU"}
                    </div>
                  </HeaderGlobalAction>
                )}
              </>
            )}
          </HeaderGlobalBar>

          {isAuthenticated && (
            <>
              {/* Right Side bar */}
              <HeaderPanel
                expanded={isSideNavExpanded}
                onHeaderPanelFocus={expandSideNav}
                href="#switcher-button"
                className="right-side-bar"
              >
                <Switcher
                  aria-label="Switcher Container"
                  expanded={isSideNavExpanded}
                >
                  <div className="user-icon-section">
                    <div className="name-circle">
                      {user?.name
                        ? user.name
                            .split(" ")[0]
                            .substring(0, 1)
                            .toUpperCase() +
                          (user.name.split(" ")[1] ?? "")
                            .substring(0, 1)
                            .toUpperCase()
                        : "DU"}
                    </div>
                    <div className="name-text">{user?.name || "Demo User"}</div>
                  </div>
                  <SwitcherDivider />

                  <SwitcherItem
                    aria-label="Settings"
                    className="switcher-item--disabled"
                  >
                    <Tooltip
                      autoAlign
                      label="Coming Soon - Feature under development"
                    >
                      <div className="text-div">Profile</div>
                    </Tooltip>
                  </SwitcherItem>

                  <SwitcherItem
                    aria-label="Settings"
                    className="switcher-item--disabled"
                  >
                    <Tooltip
                      autoAlign
                      label="Coming Soon - Feature under development"
                    >
                      <div className="text-div">Edit Profile</div>
                    </Tooltip>
                  </SwitcherItem>
                  <SwitcherItem
                    aria-label="Settings"
                    className="switcher-item--disabled"
                  >
                    <Tooltip
                      autoAlign
                      label="Coming Soon - Feature under development"
                    >
                      <div className="text-div">Settings</div>
                    </Tooltip>
                  </SwitcherItem>
                  <SwitcherItem aria-label="Settings">
                    <div className="toggle-container">
                      Dark Mode
                      <Toggle
                        onClick={themeContext.toggleTheme}
                        defaultToggled
                        id="theme-toggle"
                        labelA="Off"
                        labelB="On"
                        labelText={undefined}
                        size="sm"
                      />
                    </div>
                  </SwitcherItem>
                  <SwitcherItem aria-label="Logout" onClick={logOut}>
                    Logout
                  </SwitcherItem>
                </Switcher>
              </HeaderPanel>

              {/* Left Side Bar */}
              <SideNav
                aria-label="Side navigation"
                expanded={isLeftSideNavExpanded}
                isRail
                onSideNavBlur={openLeftSideNav}
              >
                <div
                  className="side-nav-title"
                  onClick={() => {
                    redirectToHome();
                    setIsLeftSideNavExpanded(false);
                  }}
                >
                  <span className="side-nav-title__prefix">IBM</span>
                  <span className="side-nav-title__name">
                    Touchless Forecasting for Finance
                  </span>
                </div>
                <SideNavItems>
                  <SideNavLink
                    as={Link}
                    to="/forecastinsights"
                    isActive={location.pathname === "/forecastinsights"}
                    renderIcon={Home}
                    onClick={() => setIsLeftSideNavExpanded(false)}
                  >
                    Home
                  </SideNavLink>

                  <SideNavLink
                    as={Link}
                    to="/forecastreview"
                    isActive={location.pathname === "/forecastreview"}
                    renderIcon={TextLinkAnalysis}
                    onClick={() => setIsLeftSideNavExpanded(false)}
                  >
                    Forecast Review
                  </SideNavLink>

                  <SideNavLink
                    as={Link}
                    to="/forecastadjustments"
                    isActive={location.pathname === "/forecastadjustments"}
                    renderIcon={SettingsAdjust}
                    onClick={() => setIsLeftSideNavExpanded(false)}
                  >
                    Forecast Adjustments
                  </SideNavLink>

                  {/* <Tooltip
                    autoAlign
                    label="Coming Soon - Feature under development"
                  >
                    <SideNavLink
                      renderIcon={IbmWatsonDiscovery}
                      className="disabled-nav-link"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                    >
                      Scenario Analysis
                    </SideNavLink>
                  </Tooltip>

                  <Tooltip
                    autoAlign
                    label="Coming Soon - Feature under development"
                  >
                    <SideNavLink
                      renderIcon={DocumentAdd}
                      className="disabled-nav-link"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                    >
                      Report Builder
                    </SideNavLink>
                  </Tooltip> */}
                </SideNavItems>
              </SideNav>
            </>
          )}
        </Header>

        {/* Main content wrapper - 2-column grid layout */}
        <div
          className="main-content-wrapper"
          style={
            openChatSection && isDesktopView
              ? ({ "--chat-panel-width": `${chatPanelWidth}px` } as React.CSSProperties)
              : undefined
          }
        >
          {/* Left content area that shrinks when chat opens */}
          <div className="content-area">
            <Outlet />
          </div>

          {/* Global Chat Container - Always mounted once authenticated to preserve chat history.
              Visibility is toggled via CSS so the component is never unmounted between open/close. */}
          {isAuthenticated && (
            <div
              className={`chat-bot-container${openChatSection ? " chat-bot-container--visible" : ""}`}
              ref={chatContainerRef}
              style={{
                width: openChatSection
                  ? isDesktopView
                    ? `${chatPanelWidth}px`
                    : "100%"
                  : undefined,
                display: openChatSection ? undefined : "none",
              }}
            >
              {/* Resize handle - Only above 1055px; hidden while workspace overlay is active */}
              {isDesktopView && openChatSection && !isWorkspaceMaximized && (
                <div
                  className={`chat-resize-handle ${isDraggingChat ? "dragging" : ""}`}
                  onMouseDown={handleChatMouseDown}
                  onTouchStart={handleChatTouchStart}
                >
                  <div className="chat-resize-handle-line"></div>
                </div>
              )}
              <ChatBotCarbon
                selectedConv={selectedConv}
                setSelectedConv={setSelectedConv}
                closeChat={closeChat}
                onInstanceReady={handleChatInstanceReady}
                onWorkspaceMaximizeToggle={handleWorkspaceMaximizeToggle}
              />
            </div>
          )}
        </div>
      </div>

      {/** Notification Panel */}
      <NotificationsPanel
        data={notificationData as any}
        dateTimeStyle="long"
        onClickOutside={function Hve() {}}
        onDismissAllNotifications={function Hve() {}}
        onDismissSingleNotification={function Hve() {}}
        onDoNotDisturbChange={function Hve() {}}
        onSettingsClick={function Hve() {}}
        onViewAllClick={function Hve() {}}
        open={openNotificationPanel}
        illustrationTheme={themeContext?.theme === "dark" ? "dark" : "light"}
      />

      {showInfoModal && (
        <InfoModal
          forecastInfo={forecastInfo}
          setShowInfoModal={setShowInfoModal}
        />
      )}

      {toastMessage !== null && toastMessage !== undefined && (
        <MessageToast toastType={toastType} toastMessage={toastMessage} />
      )}
    </>
  );
};

export default Layout;
