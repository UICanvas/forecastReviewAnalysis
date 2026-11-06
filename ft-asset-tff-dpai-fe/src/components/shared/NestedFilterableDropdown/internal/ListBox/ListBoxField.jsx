import React from 'react';
import PropTypes from 'prop-types';

/**
 * `ListBoxField` is responsible for creating the containing node for valid
 * elements inside of a field. It also provides a11y-related attributes like
 * `role` to make sure a user can focus the given field.
 */
const ListBoxField = ({ children = undefined, tabIndex = '0', ...rest }) => (
  <div
    role="button"
    className="cds--list-box__field"
    tabIndex={tabIndex}
    // eslint-disable-next-line react/jsx-props-no-spreading
    {...rest}>
    {children}
  </div>
);

ListBoxField.propTypes = {
  children: PropTypes.node,
  tabIndex: PropTypes.string,
};

export default ListBoxField;
