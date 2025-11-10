import React, { useState } from 'react';
import { makeStyles, Avatar } from '@material-ui/core';
import Skeleton from '@material-ui/lab/Skeleton';
import Icon from 'components/outputs/Icon';
import ChainLogo from 'components/outputs/ChainLogo';

const TransactionIconWithChain = props => {
  const {
    iconName,
    iconColor,
    color,
    image,
    blockchain,
    showChainOverlay = true,
  } = props;
  const classes = useStyles();
  const [imgLoaded, setImgLoaded] = useState(false);

  return (
    <div className={classes.container}>
      {/* Main transaction icon */}
      <div className={classes.mainIcon}>
        {image ? (
          <div>
            {!imgLoaded && (
              <Skeleton
                style={{ height: 32, width: 32, position: 'absolute' }}
                variant="circle"
                width={32}
                height={32}
              />
            )}
            <Avatar
              src={image}
              className={classes.avatar}
              imgProps={{ onLoad: () => setImgLoaded(true) }}
            />
          </div>
        ) : (
          <div className={classes.iconWrapper}>
            <Icon
              icon={iconName}
              color={iconColor ? iconColor : color}
              size={16}
            />
          </div>
        )}
      </div>

      {/* Chain logo overlay */}
      {showChainOverlay && blockchain && (
        <div className={classes.chainOverlay}>
          <div className={blockchain.toLowerCase() === 'base' ? classes.chainBackgroundSquare : classes.chainBackground}>
            <ChainLogo blockchain={blockchain} size={blockchain.toLowerCase() === 'base' ? 10 : 12} />
          </div>
        </div>
      )}
    </div>
  );
};

const useStyles = makeStyles(theme => ({
  container: {
    position: 'relative',
    display: 'inline-block',
  },
  mainIcon: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapper: {
    width: 32,
    height: 32,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 32,
    height: 32,
  },
  chainOverlay: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chainBackground: {
    width: 16,
    height: 16,
    borderRadius: '50%',
    backgroundColor: theme.palette.background.paper,
    border: '1px solid #ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chainBackgroundSquare: {
    width: 16,
    height: 16,
    borderRadius: 2,
    backgroundColor: theme.palette.background.paper,
    border: '1px solid #ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

export default TransactionIconWithChain;