import PropTypes from 'prop-types';
import React from 'react';
import classnames from 'classnames';

const GroupLabel = ({ className, children, id, ...other }) => {
  const classNames = classnames('cds--group-label', className);

  return (
    // eslint-disable-next-line react/jsx-props-no-spreading
    <label htmlFor={id} className={classNames} {...other}>
      {children}
    </label>
  );
};

GroupLabel.propTypes = {
  /**
   * Specify the content of the form label
   */
  children: PropTypes.node,

  /**
   * Provide a custom className to be applied to the containing <label> node
   */
  className: PropTypes.string,

  /**
   * Provide a unique id for the given <GroupLabel>
   */
  id: PropTypes.string,
};
export default GroupLabel;
