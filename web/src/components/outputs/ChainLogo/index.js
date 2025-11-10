import React from 'react';
import { makeStyles } from '@material-ui/core';
import Bitcoin from 'components/images/Bitcoin';
import Stellar from 'components/images/Stellar';
import Ethereum from 'components/images/Ethereum';
import Solana from 'components/images/Solana';
import Arbitrum from 'components/images/Arbitrum';
import Base, { BaseSquare } from 'components/images/Base';
import Optimism from 'components/images/Optimism';
import Polygon from 'components/images/Polygon';
import BinanceSmartChain from 'components/images/BinanceSmartChain';
import Avalanche from 'components/images/Avalanche';
import CurrencyPlaceholderImage from 'components/outputs/CurrencyPlaceholderImage';

const ChainLogo = props => {
  const { blockchain, size = 16, ...restProps } = props;
  const classes = useStyles({ size });

  if (!blockchain) return null;

  const blockchainLower = blockchain.toLowerCase();

  // Map blockchain types to their respective logos
  const getChainLogo = () => {
    switch (blockchainLower) {
      case 'bitcoin':
        return <Bitcoin width={size} height={size} primary="#F7931A" {...restProps} />;
      case 'stellar':
        return <Stellar width={size} height={size} primary="#14B6E7" {...restProps} />;
      case 'ethereum':
        return <Ethereum width={size} height={size} primary="#627EEA" {...restProps} />;
      case 'solana':
        return <Solana width={size} height={size} {...restProps} />;
      case 'arbitrum':
        return <Arbitrum width={size} height={size} primary="#12AAFF" {...restProps} />;
      case 'base':
        return <BaseSquare width={size} height={size} primary="#0052FF" {...restProps} />;
      case 'optimism':
        return <Optimism width={size} height={size} primary="#FF0420" {...restProps} />;
      case 'polygon':
        return <Polygon width={size} height={size} primary="#8247E5" {...restProps} />;
      case 'binance':
      case 'bsc':
      case 'binancesmartchain':
        return <BinanceSmartChain width={size} height={size} primary="#F0B90B" {...restProps} />;
      case 'avalanche':
      case 'avalanche_c_chain':
        return <Avalanche width={size} height={size} primary="#FF394A" {...restProps} />;
      default:
        // Generic crypto icon placeholder
        return (
          <div className={classes.placeholderContainer}>
            <div className={classes.genericPlaceholder} />
          </div>
        );
    }
  };

  return <div className={classes.container}>{getChainLogo()}</div>;
};

const useStyles = makeStyles(theme => ({
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderContainer: {
    width: ({ size }) => size,
    height: ({ size }) => size,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genericPlaceholder: {
    width: ({ size }) => size,
    height: ({ size }) => size,
    borderRadius: '50%',
    backgroundColor: theme.palette.primary.main,
    opacity: 0.7,
  },
}));

export default ChainLogo;