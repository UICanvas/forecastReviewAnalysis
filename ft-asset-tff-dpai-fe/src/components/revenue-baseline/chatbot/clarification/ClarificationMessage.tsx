import React, { useState } from 'react';
import { RadioButtonGroup, RadioButton, Checkbox, Button } from '@carbon/react';
import './ClarificationMessage.scss';

interface ClarificationOption {
  id: string;
  label: string;
  value: string;
}

interface ClarificationMessageProps {
  question: string;
  clarification_type: 'single_select' | 'multi_select';
  options: ClarificationOption[];
  onSubmit?: (selectedValues: string[]) => void;
}

const ClarificationMessage: React.FC<ClarificationMessageProps> = ({
  question,
  clarification_type,
  options,
  onSubmit,
}) => {
  const [selectedValue, setSelectedValue] = useState<string>('');
  const [selectedValues, setSelectedValues] = useState<string[]>([]);

  const handleSingleSelectChange = (value: string | number | undefined) => {
    if (value !== undefined) {
      setSelectedValue(String(value));
    }
  };

  const handleMultiSelectChange = (checked: boolean, value: string) => {
    if (checked) {
      setSelectedValues([...selectedValues, value]);
    } else {
      setSelectedValues(selectedValues.filter((v) => v !== value));
    }
  };

  const handleSubmit = () => {
    if (onSubmit) {
      const values = clarification_type === 'single_select' 
        ? [selectedValue] 
        : selectedValues;
      onSubmit(values);
    }
  };

  const canSubmit = clarification_type === 'single_select' 
    ? selectedValue !== '' 
    : selectedValues.length > 0;

  return (
    <div className="clarification-message">
      <h4 className="clarification-question">{question}</h4>

      {clarification_type === 'single_select' ? (
        <RadioButtonGroup
          name="clarification-options"
          valueSelected={selectedValue}
          onChange={handleSingleSelectChange}
          orientation="vertical"
        >
          {options.map((option) => (
            <RadioButton
              key={option.id}
              labelText={option.label}
              value={option.value}
              id={option.id}
            />
          ))}
        </RadioButtonGroup>
      ) : (
        <div className="checkbox-group">
          {options.map((option) => (
            <Checkbox
              key={option.id}
              labelText={option.label}
              id={option.id}
              checked={selectedValues.includes(option.value)}
              onChange={(e) => handleMultiSelectChange(e.target.checked, option.value)}
            />
          ))}
        </div>
      )}

      {onSubmit && (
        <div className="clarification-actions">
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!canSubmit}
          >
            Submit
          </Button>
        </div>
      )}
    </div>
  );
};

export default ClarificationMessage;

// Made with Bob