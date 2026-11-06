import { Modal } from "@carbon/react";
import type { ReactNode } from "react";

interface propType{
    modalHeading: string,
    primaryButtonText: string,
    secondaryButtonText: string,
    onRequestSubmit: () => void,
    onRequestClose: (arg0: boolean) => void | null
    children?: ReactNode
    danger?: boolean
}

const ConfirmModal = ({
    modalHeading,
    primaryButtonText,
    secondaryButtonText,
    onRequestSubmit,
    onRequestClose,
    children,
    danger,
 }:propType) => {
    // Explicit danger prop takes priority; fall back to heading-based heuristic
    const isDanger = danger !== undefined ? danger : !modalHeading.includes("Approve Forecast");

    return (
        <>
            <Modal
                danger={isDanger}
                modalHeading={modalHeading}
                onRequestClose={() => onRequestClose(false)}
                onRequestSubmit={() => onRequestSubmit()}
                open
                primaryButtonText={primaryButtonText}
                secondaryButtonText={secondaryButtonText}
            >
                {children}
            </Modal>
        </>
    )
}

export default ConfirmModal;