import React from 'react';
import './AnswerMessage.scss';

interface AnswerMessageProps {
  markdown: string;
}

const AnswerMessage: React.FC<AnswerMessageProps> = ({ markdown }) => {
  // Simple markdown to HTML conversion for basic formatting
  const convertMarkdownToHTML = (text: string): string => {
    let html = text;
    
    // Bold: **text** or __text__
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');
    
    // Italic: *text* or _text_
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/_(.*?)_/g, '<em>$1</em>');
    
    // Line breaks
    html = html.replace(/\n/g, '<br/>');
    
    // Headers: # Header
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
    
    return html;
  };

  return (
    <div 
      className="answer-message"
      dangerouslySetInnerHTML={{ __html: convertMarkdownToHTML(markdown) }}
    />
  );
};

export default AnswerMessage;

// Made with Bob