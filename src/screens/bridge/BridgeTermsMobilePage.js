import React from 'react';
import AuthForm from 'components/layout/AuthForm';
import Logo from 'components/rehive/Logo';
import Text from 'components/outputs/Text';
import { Box } from '@material-ui/core';
import { useSelector } from 'react-redux';
import { currentCompanySelector } from 'redux/auth/selectors';
import LottieImage from 'components/outputs/LottieImage';
import { makeStyles } from '@material-ui/core/styles';

const useStyles = makeStyles(theme => ({
  pageContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    padding: theme.spacing(2),
    textAlign: 'center',
  },
  successIconWrapper: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing(4),
  },
  completionTitle: {
    fontWeight: 600,
    color: '#2BB292',
    marginBottom: theme.spacing(2),
    marginTop: theme.spacing(2),
  },
  completionMessage: {
    color: '#777777',
    fontWeight: 400,
    fontSize: '1rem',
  },
}));

export default function BridgeTermsMobilePage() {
  const company = useSelector(currentCompanySelector);
  const classes = useStyles();

  return (
      <Box className={classes.pageContainer}>
        <Box className={classes.successIconWrapper}>
          <LottieImage name="success" size={200} />
          <Text variant="h5" className={classes.completionTitle}>
            Verification Step Complete
          </Text>
          <Text variant="body1" className={classes.completionMessage}>
            Please return to the app to continue onboarding
          </Text>
        </Box>
      </Box>
  );
}