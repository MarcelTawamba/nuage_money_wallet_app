import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { makeStyles } from '@material-ui/styles';
import Text from 'components/outputs/Text';
import { standardizeString } from '@nuage/shared/utils/general';

const findColor = status => {
  const statusLower = status?.toLowerCase();
  switch (statusLower) {
    case 'available':
    case 'purchased':
    case 'accepted':
    case 'complete':
      return 'positive';
    case 'redeemed':
      return 'font';
    case 'failed':
    case 'expired':
      return 'negative';
    case 'pending':
      return 'font';
    default:
      return 'font';
  }
};

const useStyles = makeStyles(theme => ({
  container: {
    padding: 0,
    display: 'flex',
    alignItems: 'center',
  },
  text: {
    color: props => theme.palette[findColor(props.children)].main,
    fontWeight: 500,
    fontSize: '0.875rem',
  },
}));

const StatusOutput = props => {
  const { children } = props;
  const classes = useStyles(props);

  return (
    <div className={classes.container}>
      <Text className={classes.text}>{standardizeString(children)}</Text>
    </div>
  );
};

StatusOutput.propTypes = {};

StatusOutput.defaultProps = {};

export default StatusOutput;
