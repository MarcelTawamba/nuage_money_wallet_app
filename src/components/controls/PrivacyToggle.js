import React from 'react';
import { makeStyles } from '@material-ui/styles';
import VisibilityIcon from '@material-ui/icons/Visibility';
import VisibilityOffIcon from '@material-ui/icons/VisibilityOff';
import { usePrivacy } from 'contexts';
import { View } from 'components/layout/View';
import Text from 'components/outputs/Text';

const useStyles = makeStyles(theme => ({
  container: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing(0.5),
    paddingLeft: 0,
    width: '100%',
    cursor: 'pointer',
  },
  row: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: theme.spacing(1),
    paddingRight: theme.spacing(1),
    width: '100%',
    borderRadius: 20,
    transition: 'background-color 0.2s ease',
    minHeight: 40,
    '&:hover': {
      backgroundColor: '#FAFAFA',
    },
  },
  icon: {
    paddingRight: theme.spacing(1),
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

const PrivacyToggle = ({ label = "Hide sensitive data", ...props }) => {
  const classes = useStyles();
  const { isPrivacyModeEnabled, togglePrivacyMode } = usePrivacy();

  return (
    <div className={classes.container} onClick={togglePrivacyMode}>
      <div className={classes.row}>
        <div className={classes.icon}>
          {isPrivacyModeEnabled ? 
            <VisibilityOffIcon style={{ fontSize: 20, color: '#BEBEBE' }} /> : 
            <VisibilityIcon style={{ fontSize: 20, color: '#BEBEBE' }} />
          }
        </div>
        <Text myColor="font" id={label} />
      </div>
    </div>
  );
};

export default PrivacyToggle;