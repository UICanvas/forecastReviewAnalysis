import cx from 'classnames';
import React from 'react';
import PropTypes from 'prop-types';
import { ListBoxType } from './ListBoxPropTypes.js';

const handleOnKeyDown = event => {
  if (event.keyCode === 27) {
    event.stopPropagation();
  }
};

const handleClick = event => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * `ListBox` is a generic container component that handles creating the
 * container class name in response to certain props.
 */
const ListBox = ({
  ariaLabel = 'Choose an item',
  children = undefined,
  className: containerClassName = undefined,
  disabled,
  innerRef,
  type = 'default',
  invalid = undefined,
  invalidText = undefined,
  isOpen = undefined,
  role,
  ...rest
}) => {
  const className = cx({
    [containerClassName]: !!containerClassName,
    'cds--list-box': true,
    'cds--list-box--inline': type === 'inline',
    'cds--list-box--disabled': disabled,
    'cds--list-box--expanded': isOpen,
  });

  return (
    <>
      <div
        role={role || 'listbox'}
        aria-label={ariaLabel}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...rest}
        className={className}
        ref={innerRef}
        onKeyDown={handleOnKeyDown}
        onClick={handleClick}
        data-invalid={invalid || undefined}
        aria-invalid={invalid || undefined}>
        {children}
      </div>
      {invalid ? (
        <div className="cds--form-requirement">{invalidText}</div>
      ) : null}
    </>
  );
};

ListBox.propTypes = {
  children: PropTypes.node,

  /**
   * Specify a class name to be applied on the containing list box node
   */
  className: PropTypes.string,

  /**
   * `innerRef` hook used for libraries like Downshift that require a reference
   * on a container node when it is not a native element
   */
  innerRef: PropTypes.func.isRequired,

  /**
   * Specify whether the ListBox is currently disabled
   */
  disabled: PropTypes.bool.isRequired,

  /**
   * Specify the "type" of the ListBox. Currently supports either `default` or
   * `inline` as an option.
   */
  type: ListBoxType,

  /**
   * Specify the "aria-label" of the ListBox.
   */
  ariaLabel: PropTypes.string,

  invalid: PropTypes.bool,
  invalidText: PropTypes.string,
  isOpen: PropTypes.bool,
  role: PropTypes.string,
};

export default ListBox;
