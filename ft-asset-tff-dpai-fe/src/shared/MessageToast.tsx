import { ToastNotification } from "@carbon/react";
import ReactDOM from "react-dom";
import type { StateType, ToastType } from "../types/globalTypes";
import config from "../config/config";
import { useEffect } from "react";
import { uiActions } from "../features/uiSlice";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

const MessageToast = ({ toastType, toastMessage }: ToastType) => {

    const dispatch = useDispatch();
    const redirectTo = useSelector((state: StateType) => state.ui.toast?.redirectTo) || null;
    const navigate = useNavigate();

    useEffect(() => {
        if (toastMessage && redirectTo?.trim()) {
            // First navigate (immediate)
            navigate(redirectTo);

            // Then show toast on the new page
            // Toast will be shown after navigation completes
            const timer = setTimeout(() => {
                dispatch(uiActions.clearToast());
            }, config.TOAST_MESSAGE_TIMEOUT);

            return () => clearTimeout(timer);
        } else if (toastMessage) {
            // No redirect, just clear toast
            const timer = setTimeout(() => {
                dispatch(uiActions.clearToast());
            }, config.TOAST_MESSAGE_TIMEOUT);
            return () => clearTimeout(timer);
        }
    }, [toastMessage, dispatch, navigate, redirectTo]);


    return ReactDOM.createPortal(
        <ToastNotification
            aria-label="closes notification"
            kind={toastType}
            timeout={config.TOAST_MESSAGE_TIMEOUT}
            title={toastMessage}>
        </ToastNotification>,
        document.getElementById("toast-container") as HTMLElement
    );

}

export default MessageToast;