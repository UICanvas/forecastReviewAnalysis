import React, { useState, useEffect, useCallback, useContext } from "react";
import { ActionableNotification } from "@carbon/react";
import "./TimedToast.scss";
import ReactDOM from "react-dom";
import { ThemeContext } from "../../../contexts/ThemeContext";

export interface TimedToastProps {
  /** Time in seconds before the toast auto-closes */
  timeInSeconds: number;
  /** Toast title */
  title: string;
  /** Toast subtitle/message */
  subtitle?: string;
  /** Toast kind */
  kind?:
    | "error"
    | "info"
    | "info-square"
    | "success"
    | "warning"
    | "warning-alt";
  /** Callback when undo is clicked */
  onUndo?: () => void;
  /** Callback when toast is closed */
  onClose?: () => void;
  /** Show undo action */
  showUndo?: boolean;
  /** Custom undo button text */
  undoText?: string;
}

export const TimedToast: React.FC<TimedToastProps> = ({
  timeInSeconds,
  title,
  subtitle,
  kind = "info",
  onUndo,
  onClose,
  showUndo = true,
  undoText = "Undo",
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [remainingTime, setRemainingTime] = useState(timeInSeconds);
  const [isPaused, setIsPaused] = useState(false);
  const theme = useContext(ThemeContext);

  useEffect(() => {
    if (!isOpen || isPaused || remainingTime <= 0) return;

    const timer = setInterval(() => {
      setRemainingTime((prev) => {
        if (prev <= 1) {
          handleClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, isPaused, remainingTime]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    onClose?.();
  }, [onClose]);

  const handleUndo = useCallback(() => {
    setIsOpen(false);
    onUndo?.();
  }, [onUndo]);

  const handleMouseEnter = () => {
    setIsPaused(true);
  };

  const handleMouseLeave = () => {
    setIsPaused(false);
  };

  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <div
      className="timed-toast-wrapper"
      // onMouseEnter={handleMouseEnter}
      // onMouseLeave={handleMouseLeave}
    >
      <ActionableNotification
        kind={kind}
        title={title}
        subtitle={subtitle}
        caption={`This action cannot be undone in ${remainingTime}s`}
        onClose={handleClose}
        onActionButtonClick={showUndo && onUndo ? handleUndo : undefined}
        actionButtonLabel={showUndo && onUndo ? undoText : undefined}
        lowContrast={theme?.theme == ("light" as any)}
        hideCloseButton={false}
        inline={false}
        className="timed-toast-primary-action"
      />
      <div className="timed-toast-progress">
        <div
          className="timed-toast-progress-bar"
          style={{
            width: `${(remainingTime / timeInSeconds) * 100}%`,
            animationPlayState: isPaused ? "paused" : "running",
          }}
        />
      </div>
    </div>,
    document.getElementById("toast-container") as HTMLElement,
  );
};

export default TimedToast;
