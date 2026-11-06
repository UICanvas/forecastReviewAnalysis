import React from 'react';
import PropTypes from 'prop-types';

/**
 * `ListBoxMenu` is a simple container node that isolates the `list-box__menu`
 * class into a single component. It is also being used to validate given
 * `children` components.
 */
const ListBoxMenu = React.forwardRef(
  ({ children = undefined, ...rest }, ref) => (
    // eslint-disable-next-line react/jsx-props-no-spreading
    <div className="cds--list-box__menu" ref={ref} {...rest}>
      {children}
    </div>
  )
);

ListBoxMenu.displayName = 'ListBoxMenu';

ListBoxMenu.propTypes = {
  children: PropTypes.node,
};
export default ListBoxMenu;
