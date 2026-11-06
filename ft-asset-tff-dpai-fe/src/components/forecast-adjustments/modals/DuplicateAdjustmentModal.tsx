import { useState, useEffect } from "react";
import { Modal, TextInput, TextArea } from "@carbon/react";
import "./DuplicateAdjustmentModal.scss";

interface Props {
  open: boolean;
  adjustmentName: string;
  reasonOfAdjustment: string;
  existingNames?: string[];
  onClose: () => void;
  onSave: (name: string, reason: string) => void;
}

const MAX_REASON_LENGTH = 500;

const DuplicateAdjustmentModal = ({
  open,
  adjustmentName,
  reasonOfAdjustment,
  existingNames = [],
  onClose,
  onSave,
}: Props) => {
  const [name, setName] = useState(adjustmentName);
  const [reason, setReason] = useState(reasonOfAdjustment);
  const [nameError, setNameError] = useState("");
  const [reasonError, setReasonError] = useState("");

  // Reset fields whenever the modal opens with new row data
  useEffect(() => {
    if (open) {
      setName(adjustmentName);
      setReason(reasonOfAdjustment);
      setNameError("");
      setReasonError("");
    }
  }, [open, adjustmentName, reasonOfAdjustment]);

  const validate = (): boolean => {
    let valid = true;

    if (!name.trim()) {
      setNameError("Adjustment name is required");
      valid = false;
    } else if (
      existingNames.some(
        (n) => n.trim().toLowerCase() === name.trim().toLowerCase()
      )
    ) {
      setNameError(
        "An adjustment with this name already exists. Please choose a different name."
      );
      valid = false;
    } else {
      setNameError("");
    }

    if (!reason.trim()) {
      setReasonError("Please enter an adjustment reason");
      valid = false;
    } else {
      setReasonError("");
    }

    return valid;
  };

  const handleSave = () => {
    if (validate()) {
      onSave(name.trim(), reason.trim());
    }
  };

  const handleClose = () => {
    setNameError("");
    setReasonError("");
    onClose();
  };

  return (
    <Modal
      open={open}
      modalHeading="Duplicate Adjustment"
      primaryButtonText="Save"
      secondaryButtonText="Cancel"
      onRequestSubmit={handleSave}
      onRequestClose={handleClose}
      onSecondarySubmit={handleClose}
      size="md"
    >
      <div className="duplicate-adj-modal__body">
        <TextInput
          id="duplicate-adj-name"
          labelText="Adjustment Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (nameError) setNameError("");
          }}
          invalid={!!nameError}
          invalidText={nameError}
        />

        <div className="duplicate-adj-modal__reason-wrapper">
          <div className="duplicate-adj-modal__reason-header">
            <span>Reason for adjustment</span>
            <span className="duplicate-adj-modal__char-count">
              {reason.length}/{MAX_REASON_LENGTH}
            </span>
          </div>
          <TextArea
            id="duplicate-adj-reason"
            labelText=""
            hideLabel
            value={reason}
            onChange={(e) => {
              if (e.target.value.length <= MAX_REASON_LENGTH) {
                setReason(e.target.value);
              }
              if (reasonError && e.target.value.trim()) setReasonError("");
            }}
            invalid={!!reasonError}
            invalidText={reasonError}
            rows={6}
          />
        </div>
      </div>
    </Modal>
  );
};

export default DuplicateAdjustmentModal;
