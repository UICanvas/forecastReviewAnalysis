import { useState } from 'react';
import {
  Modal,
  Button,
  RadioButton,
  RadioButtonGroup,
  Checkbox,
  TextInput,
  Tile,
} from '@carbon/react';
import { ChevronLeft, ChevronRight } from '@carbon/icons-react';
import './ClarificationModal.scss';

export interface ClarificationOption {
  id: string;
  label: string;
  value: string;
  description?: string;
  allowFreeText?: boolean;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  type: 'single' | 'multi' | 'freetext';
  options?: ClarificationOption[];
  placeholder?: string;
}

interface ClarificationModalProps {
  open: boolean;
  questions: ClarificationQuestion[];
  onSubmit: (responses: Record<string, any>) => void;
  onCancel: () => void;
}

const ClarificationModal = ({
  open,
  questions,
  onSubmit,
  onCancel,
}: ClarificationModalProps) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, any>>({});
  const [freeTextInputs, setFreeTextInputs] = useState<Record<string, string>>({});

  const currentQuestion = questions[currentQuestionIndex];
  const isLastQuestion = currentQuestionIndex === questions.length - 1;
  const isFirstQuestion = currentQuestionIndex === 0;

  const handleSingleSelection = (value: string | number | undefined) => {
    if (value !== undefined) {
      setResponses({
        ...responses,
        [currentQuestion.id]: String(value),
      });
    }
  };

  const handleMultiSelection = (optionId: string, checked: boolean) => {
    const currentSelections = responses[currentQuestion.id] || [];
    
    if (checked) {
      setResponses({
        ...responses,
        [currentQuestion.id]: [...currentSelections, optionId],
      });
    } else {
      setResponses({
        ...responses,
        [currentQuestion.id]: currentSelections.filter((id: string) => id !== optionId),
      });
    }
  };

  const handleFreeTextChange = (optionId: string, value: string) => {
    setFreeTextInputs({
      ...freeTextInputs,
      [`${currentQuestion.id}_${optionId}`]: value,
    });
  };

  const handleFreeTextInput = (value: string) => {
    setResponses({
      ...responses,
      [currentQuestion.id]: value,
    });
  };

  const handleNext = () => {
    if (!isLastQuestion) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const handlePrevious = () => {
    if (!isFirstQuestion) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const handleSubmit = () => {
    // Merge free text inputs with main responses
    const finalResponses = { ...responses };
    Object.keys(freeTextInputs).forEach((key) => {
      if (freeTextInputs[key]) {
        const [questionId, optionId] = key.split('_');
        if (!finalResponses[`${questionId}_freetext`]) {
          finalResponses[`${questionId}_freetext`] = {};
        }
        finalResponses[`${questionId}_freetext`][optionId] = freeTextInputs[key];
      }
    });
    
    onSubmit(finalResponses);
    // Reset state
    setCurrentQuestionIndex(0);
    setResponses({});
    setFreeTextInputs({});
  };

  const isCurrentQuestionAnswered = () => {
    const response = responses[currentQuestion.id];
    
    if (currentQuestion.type === 'single') {
      return !!response;
    } else if (currentQuestion.type === 'multi') {
      return response && response.length > 0;
    } else if (currentQuestion.type === 'freetext') {
      return response && response.trim().length > 0;
    }
    
    return false;
  };

  const renderQuestion = () => {
    if (!currentQuestion) return null;

    switch (currentQuestion.type) {
      case 'single':
        return (
          <RadioButtonGroup
            name={currentQuestion.id}
            valueSelected={responses[currentQuestion.id] || ''}
            onChange={handleSingleSelection}
            orientation="vertical"
          >
            {currentQuestion.options?.map((option) => (
              <div key={option.id} className="clarification-option">
                <RadioButton
                  labelText={option.label}
                  value={option.value}
                  id={`${currentQuestion.id}-${option.id}`}
                />
                {option.description && (
                  <p className="option-description">{option.description}</p>
                )}
                {option.allowFreeText && responses[currentQuestion.id] === option.value && (
                  <TextInput
                    id={`freetext-${option.id}`}
                    labelText="Please specify"
                    placeholder="Enter details..."
                    value={freeTextInputs[`${currentQuestion.id}_${option.id}`] || ''}
                    onChange={(e) => handleFreeTextChange(option.id, e.target.value)}
                    className="freetext-input"
                  />
                )}
              </div>
            ))}
          </RadioButtonGroup>
        );

      case 'multi':
        return (
          <div className="multi-select-options">
            {currentQuestion.options?.map((option) => {
              const isChecked = (responses[currentQuestion.id] || []).includes(option.value);
              return (
                <div key={option.id} className="clarification-option">
                  <Checkbox
                    labelText={option.label}
                    id={`${currentQuestion.id}-${option.id}`}
                    checked={isChecked}
                    onChange={(_, { checked }) => handleMultiSelection(option.value, checked)}
                  />
                  {option.description && (
                    <p className="option-description">{option.description}</p>
                  )}
                  {option.allowFreeText && isChecked && (
                    <TextInput
                      id={`freetext-${option.id}`}
                      labelText="Please specify"
                      placeholder="Enter details..."
                      value={freeTextInputs[`${currentQuestion.id}_${option.id}`] || ''}
                      onChange={(e) => handleFreeTextChange(option.id, e.target.value)}
                      className="freetext-input"
                    />
                  )}
                </div>
              );
            })}
          </div>
        );

      case 'freetext':
        return (
          <TextInput
            id={currentQuestion.id}
            labelText=""
            placeholder={currentQuestion.placeholder || 'Enter your response...'}
            value={responses[currentQuestion.id] || ''}
            onChange={(e) => handleFreeTextInput(e.target.value)}
          />
        );

      default:
        return null;
    }
  };

  return (
    <Modal
      open={open}
      onRequestClose={onCancel}
      modalHeading="We need some clarification"
      primaryButtonText={isLastQuestion ? 'Submit' : 'Next'}
      secondaryButtonText={isFirstQuestion ? 'Cancel' : 'Previous'}
      onRequestSubmit={isLastQuestion ? handleSubmit : handleNext}
      onSecondarySubmit={isFirstQuestion ? onCancel : handlePrevious}
      primaryButtonDisabled={!isCurrentQuestionAnswered()}
      className="clarification-modal"
      size="md"
    >
      <div className="clarification-content">
        <div className="question-progress">
          <span className="progress-text">
            Question {currentQuestionIndex + 1} of {questions.length}
          </span>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{
                width: `${((currentQuestionIndex + 1) / questions.length) * 100}%`,
              }}
            />
          </div>
        </div>

        <div className="question-container">
          <h4 className="question-text">{currentQuestion?.question}</h4>
          <div className="question-options">{renderQuestion()}</div>
        </div>

        <div className="navigation-indicators">
          {questions.map((_, index) => (
            <div
              key={index}
              className={`indicator ${index === currentQuestionIndex ? 'active' : ''} ${
                responses[questions[index].id] ? 'completed' : ''
              }`}
            />
          ))}
        </div>
      </div>
    </Modal>
  );
};

export default ClarificationModal;

// Made with Bob
