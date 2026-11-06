import cx from 'classnames';
import React from 'react';
import PropTypes from 'prop-types';
import { ChevronDown } from '@carbon/icons-react';
import { useTranslation } from 'src/Utilities/i18n/index.js';

const ExpandIcon = ({ isExpanded, overrideTranslations = undefined }) => {
  const { t } = useTranslation();
  const className = cx({
    'cds--list-box__menu-icon': true,
    'cds--list-box__menu-icon--open': isExpanded,
  });
  const description = isExpanded
    ? overrideTranslations?.('collapse.group') || t('Collapse group')
    : overrideTranslations?.('expand.group') || t('Expand group');

  return (
    <div className={className}>
      <ChevronDown name="chevron--down" aria-label={description}>
        <title>{description}</title>
      </ChevronDown>
    </div>
  );
};

ExpandIcon.propTypes = {
  /**
   * Specify whether the group is currently expanded, which will influence the
   * direction of the icon
   */
  isExpanded: PropTypes.bool.isRequired,

  /**
   * i18n hook used to provide the appropriate description for the given
   * icon. This function takes in an id and should
   * return a string message for that given message id.
   */
  overrideTranslations: PropTypes.func,
};

export default ExpandIcon;
