import React from 'react';
import { makeStyles } from '@material-ui/styles';
import Text from './Text';
import { usePrivacy } from 'contexts';

const useStyles = makeStyles(theme => ({
  blurred: {
    filter: 'blur(6px)',
    transition: 'filter 0.2s ease-in-out',
    userSelect: 'none',
  },
  normal: {
    filter: 'none',
    transition: 'filter 0.2s ease-in-out',
  },
}));

const PrivacyText = ({ sensitive = true, children, style = {}, ...props }) => {
  const classes = useStyles();
  const { isPrivacyModeEnabled } = usePrivacy();

  const shouldBlur = sensitive && isPrivacyModeEnabled;
  
  const blurStyle = shouldBlur ? classes.blurred : classes.normal;
  const combinedStyle = {
    ...style,
  };

  return (
    <Text
      className={blurStyle}
      style={combinedStyle}
      {...props}
    >
      {children}
    </Text>
  );
};

export default PrivacyText;