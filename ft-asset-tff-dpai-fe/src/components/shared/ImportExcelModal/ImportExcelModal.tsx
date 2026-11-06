import { useState, useRef } from "react";
import {
  Button,
  InlineLoading,
  Modal,
  ProgressIndicator,
  ProgressStep,
} from "@carbon/react";
import {
  CheckmarkFilled,
  ErrorFilled,
  Renew,
} from "@carbon/icons-react";
import "./ImportExcelModal.scss";

// ─── Types ────────────────────────────────────────────────────────────────────

type ModalStep = "upload" | "validating" | "error" | "success";

export interface ValidationError {
  message: string;
}

export interface ImportExcelModalProps {
  /** Whether the modal is open */
  open: boolean;
  /** Called when the modal is dismissed (Cancel / close button) */
  onClose: () => void;
  /**
   * Called when "Validate" is clicked. Should return a promise that resolves
   * with either { ok: true; summary: string } or { ok: false; errors: ValidationError[] }.
   * If omitted, a mock 1.5s validation is performed.
   */
  onValidate?: (file: File) => Promise<
    | { ok: true; summary: string }
    | { ok: false; errors: ValidationError[] }
  >;
  /**
   * Called when the user confirms import on the success step.
   * Receives the selected File.
   */
  onImport?: (file: File) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

const ImportExcelModal = ({
  open,
  onClose,
  onValidate,
  onImport,
}: ImportExcelModalProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<ModalStep>("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
  const [successSummary, setSuccessSummary] = useState("");

  // ── Reset state whenever the modal opens ──────────────────────────────
  const resetState = () => {
    setStep("upload");
    setSelectedFile(null);
    setValidationErrors([]);
    setSuccessSummary("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  // ── File selection ────────────────────────────────────────────────────
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
  };

  const handleSelectFileClick = () => {
    fileInputRef.current?.click();
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── Validate ──────────────────────────────────────────────────────────
  const handleValidate = async () => {
    if (!selectedFile) return;
    setStep("validating");

    try {
      let result: { ok: true; summary: string } | { ok: false; errors: ValidationError[] };

      if (onValidate) {
        result = await onValidate(selectedFile);
      } else {
        // Mock: 1.5 s then succeed
        await new Promise((r) => setTimeout(r, 1500));
        result = {
          ok: true,
          summary:
            "Validated — 12 grains parsed · percentages total 100% · reconciles to $100,000.00",
        };
      }

      if (result.ok) {
        setSuccessSummary(result.summary);
        setStep("success");
      } else {
        setValidationErrors(result.errors);
        setStep("error");
      }
    } catch {
      setValidationErrors([{ message: "An unexpected error occurred. Please try again." }]);
      setStep("error");
    }
  };

  // ── Retry (back to upload with file retained) ─────────────────────────
  const handleRetry = () => {
    setValidationErrors([]);
    setStep("upload");
  };

  // ── Back (from error/success to upload) ───────────────────────────────
  const handleBack = () => {
    setValidationErrors([]);
    setSuccessSummary("");
    setStep("upload");
  };

  // ── Import ────────────────────────────────────────────────────────────
  const handleImport = () => {
    if (selectedFile) onImport?.(selectedFile);
    handleClose();
  };

  // ── Progress step computation ─────────────────────────────────────────
  const uploadComplete = step === "error" || step === "success" || step === "validating";
  const validateCurrent = step === "validating";
  const validateComplete = step === "success";
  const validateInvalid = step === "error";

  // ── Derived booleans ──────────────────────────────────────────────────
  const isValidating = step === "validating";
  const isUploadStep = step === "upload";
  const isErrorStep = step === "error";
  const isSuccessStep = step === "success";
  const isReviewStep = isErrorStep || isSuccessStep;

  return (
    <Modal
      open={open}
      modalHeading="Import Excel Sheet"
      passiveModal
      onRequestClose={handleClose}
      className="import-excel-modal"
      size="sm"
    >
      {/* ── Progress indicator ── */}
      <div className="iem-progress">
        <ProgressIndicator currentIndex={isReviewStep ? 1 : 0} spaceEqually>
          <ProgressStep
            label="Upload file"
            complete={uploadComplete}
            current={isUploadStep || isValidating}
          />
          <ProgressStep
            label="Validate"
            complete={validateComplete}
            current={validateCurrent || isReviewStep}
            invalid={validateInvalid}
          />
        </ProgressIndicator>
      </div>

      <div className="iem-divider" />

      {/* ── Body ── */}
      <div className="iem-body">
        {/* ── Upload / validating step ── */}
        {(isUploadStep || isValidating) && (
          <div className="iem-upload-section">
            <div className="iem-upload-header">
              <p className="iem-upload-title">Upload files</p>
              <p className="iem-upload-desc">
                Maximum file size is (10 MB). Supported file type: .xls.
              </p>
            </div>

            {/* Hidden native file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xls,.xlsx"
              className="iem-file-input"
              onChange={handleFileChange}
              aria-label="Select Excel file"
            />

            <Button
              kind="tertiary"
              size="sm"
              className="iem-select-btn"
              onClick={handleSelectFileClick}
              disabled={isValidating}
            >
              Select file
            </Button>

            {/* File chip */}
            {selectedFile && (
              <div className="iem-file-chip">
                <span className="iem-file-chip__name">{selectedFile.name}</span>
                <button
                  className="iem-file-chip__remove"
                  aria-label="Remove file"
                  onClick={handleRemoveFile}
                  disabled={isValidating}
                >
                  <CheckmarkFilled size={16} className="iem-file-chip__check" />
                </button>
              </div>
            )}

            {/* Spinner overlay while validating */}
            {isValidating && (
              <div className="iem-loading-overlay" aria-label="Validating file">
                <InlineLoading description="Validating…" status="active" />
              </div>
            )}
          </div>
        )}

        {/* ── Error step ── */}
        {isErrorStep && (
          <div className="iem-result-section">
            <div className="iem-banner iem-banner--error">
              <ErrorFilled size={16} className="iem-banner__icon" />
              <div className="iem-banner__text">
                <span className="iem-banner__title">
                  Validation failed — {validationErrors.length} error
                  {validationErrors.length !== 1 ? "s" : ""}
                </span>
                <span className="iem-banner__subtitle">
                  Fix these in {selectedFile?.name ?? "the file"} and upload it again.
                </span>
              </div>
              <button
                className="iem-banner__retry"
                onClick={handleRetry}
                aria-label="Retry upload"
              >
                Retry <Renew size={16} />
              </button>
            </div>

            <ul className="iem-error-list">
              {validationErrors.map((err, i) => (
                <li key={i} className="iem-error-list__item">
                  {err.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── Success step ── */}
        {isSuccessStep && (
          <div className="iem-result-section">
            <div className="iem-banner iem-banner--success">
              <CheckmarkFilled size={16} className="iem-banner__icon" />
              <div className="iem-banner__text">
                <span className="iem-banner__title">Successfully analyzed</span>
                <span className="iem-banner__subtitle">{successSummary}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Footer buttons ── */}
      <div className="iem-footer">
        {/* Upload step: Cancel + Validate */}
        {(isUploadStep || isValidating) && (
          <>
            <Button
              kind="secondary"
              size="xl"
              className="iem-footer__btn iem-footer__btn--secondary"
              onClick={handleClose}
              disabled={isValidating}
            >
              Cancel
            </Button>
            <Button
              kind="primary"
              size="xl"
              className="iem-footer__btn iem-footer__btn--primary"
              onClick={handleValidate}
              disabled={!selectedFile || isValidating}
            >
              {isValidating ? "Validating…" : "Validate"}
            </Button>
          </>
        )}

        {/* Review steps (error / success): Back + Import */}
        {isReviewStep && (
          <>
            <Button
              kind="secondary"
              size="xl"
              className="iem-footer__btn iem-footer__btn--secondary"
              onClick={handleBack}
            >
              Back
            </Button>
            <Button
              kind="primary"
              size="xl"
              className="iem-footer__btn iem-footer__btn--primary"
              onClick={handleImport}
              disabled={isErrorStep}
            >
              Import
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
};

export default ImportExcelModal;
