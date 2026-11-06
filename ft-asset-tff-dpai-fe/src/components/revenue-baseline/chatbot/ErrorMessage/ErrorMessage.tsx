import React from 'react';
import { ErrorFilled } from '@carbon/icons-react';
import './ErrorMessage.scss';

interface ErrorMessageProps {
  message: string;
  code?: string;
}

const ErrorMessage: React.FC<ErrorMessageProps> = ({ message, code }) => {
  return (
    <div className="error-message">
      <div className="error-header">
        <ErrorFilled size={20} className="error-icon" />
        <span className="error-title">Error</span>
        {code && <span className="error-code">({code})</span>}
      </div>
      <div className="error-content">
        {message}
      </div>
    </div>
  );
};

export default ErrorMessage;

// Made with Bob