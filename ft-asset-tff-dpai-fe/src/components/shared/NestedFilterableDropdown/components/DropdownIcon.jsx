import cx from 'classnames';
import React from 'react';
import PropTypes from 'prop-types';
import { ChevronDown } from '@carbon/icons-react';
import { useTranslation } from 'src/Utilities/i18n/index.js';

/**
 * `ListBoxMenuIcon` is used to orient the icon up or down depending on the
 * state of the menu for a given `ListBox`
 */
const DropdownIcon = ({ isOpen, overrideTranslations = undefined }) => {
  const { t } = useTranslation();
  const className = cx({
    'cds--list-box__menu-icon': true,
    'cds--list-box__menu-icon--open': isOpen,
  });
  const description = isOpen
    ? overrideTranslations?.('close.menu') || t('Close menu')
    : overrideTranslations?.('open.menu') || t('Open menu');

  return (
    <div className={className}>
      <ChevronDown name="chevron--down" aria-label={description}>
        <title>{description}</title>
      </ChevronDown>
    </div>
  );
};

DropdownIcon.propTypes = {
  /**
   * Specify whether the menu is currently open, which will influence the
   * direction of the menu icon
   */
  isOpen: PropTypes.bool.isRequired,

  /**
   * i18n hook used to provide the appropriate description for the given menu
   * icon. This function takes in an id and should
   * return a string message for that given message id.
   */
  overrideTranslations: PropTypes.func,
};

export default DropdownIcon;
