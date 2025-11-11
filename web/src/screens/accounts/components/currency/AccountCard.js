import React, { useState, useEffect } from 'react';
import { useTheme } from 'components/app/context';
import {
  concatCryptoAccount,
  concatBankAccount,
  getSmartBankAccountDisplay,
  getCurrencyCode,
  hexToRgb,
} from '@nuage/shared/utils/general';
import { isV2Config } from 'util/bankConfig';

import CurrencyBadge from './CurrencyBadge';
import { View } from 'components/layout/View';
import Text from 'components/outputs/Text';
import { hasStellarTrustline } from 'util/crypto/stellar';
import Icon from 'components/outputs/NewIcon';
import { CircularProgress } from '@material-ui/core';
import { useSelector } from 'react-redux';
import { currentCompanyServicesSelector } from 'redux/auth/selectors';
import Image from 'components/outputs/Image';
import Flag from 'react-world-flags';

// Helper function to get country code for currency flag
const getCurrencyCountryCode = (currencyCode) => {
  switch (currencyCode?.toUpperCase()) {
    case 'USD':
      return 'US';
    case 'EUR':
      return 'EU'; // European Union flag
    case 'GBP':
      return 'GB';
    case 'CAD':
      return 'CA';
    case 'AUD':
      return 'AU';
    case 'JPY':
      return 'JP';
    case 'CHF':
      return 'CH';
    case 'MXN':
      return 'MX';
    default:
      return null;
  }
};

export default function AccountCard(props) {
  let {
    item,
    currency,
    crypto,
    selected,
    onPress,
    trustlineHook,
    badgeRightAlign,
    disabled,
    disableHover,
    bankConfig,
  } = props;
  const { colors } = useTheme();

  const [loading, setLoading] = useState(true);
  const trustlineHookLocal = useState(true);
  const [showTrustlineError, setShowTrustlineError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  if (!trustlineHook) {
    trustlineHook = trustlineHookLocal;
  }

  const type = item?.crypto_type;
  const isStellar = type === 'stellar';
  const isTestnet = item.network === 'testnet' ? true : false;

  // Smart display logic for bank accounts
  let title, accountText, accountText2;
  
  if (item.address) {
    // Crypto account
    title = item.metadata && item.metadata.name ? item.metadata.name : item.name;
    accountText = concatCryptoAccount(item, true, true)[0];
    accountText2 = isStellar ? concatCryptoAccount(item, true, true)[1] : '';
  } else {
    // Bank account - use smart display
    const smartDisplay = getSmartBankAccountDisplay(item);
    title = smartDisplay.primaryText;
    accountText = smartDisplay.secondaryText;
    accountText2 = '';
  }

  const [hasTrustline, setHasTrustline] = trustlineHook;
  useEffect(() => {
    async function testTrustline(address) {
      let resp = await hasStellarTrustline(
        accountText,
        currency?.code,
        address,
        isTestnet,
      );
      setHasTrustline(resp);
      setLoading(false);
    }
    if (
      isStellar &&
      crypto &&
      currency?.currency?.code !== 'XLM' &&
      currency?.currency?.code !== 'TXLM'
    ) {
      setLoading(true);
      setHasTrustline(false);
      const assetDetails = currency?.crypto
        ? crypto?.[currency?.crypto?.blockchain][
            currency?.crypto?.network
          ]?.assetsDetails?.find(asset => asset.currency_code === currency.code)
        : {};
      testTrustline(assetDetails?.address);
    } else {
      setLoading(false);
    }
  }, [isStellar, accountText, currency?.code, crypto]);

  useEffect(() => {
    const _showTrustlineError = loading
      ? false
      : isStellar &&
        !hasTrustline &&
        currency?.currency?.code !== 'XLM' &&
        currency?.currency?.code !== 'TXLM';
    // TODO: Remove temporary bypass of trustline warning
    // Replaced the code below as it was not functioning correctly.
    // setShowTrustlineError(_showTrustlineError);
    // typeof props.setShowTrustlineError === 'function' &&
    //   props.setShowTrustlineError(_showTrustlineError);
    setShowTrustlineError(false);
  }, [hasTrustline, currency, loading]);

  // Determine background color based on state
  let backgroundColor = 'transparent'; // Default
  if (isHovered && !disabled && !disableHover) {
    backgroundColor = '#F5F5F5'; // Hover color
  }
  if (selected) {
    // Selection color overrides hover, handle error case too
    backgroundColor = showTrustlineError
      ? 'rgba(204, 37, 56, 0.1)' // Error selection color
      : hexToRgb(colors.primary, 0.1); // Normal selection color
  }

  let viewStyle = {
    cursor: disabled ? 'default' : 'pointer',
    transition: 'background-color 0.2s ease',
    backgroundColor: backgroundColor, // Apply the calculated background color
    borderRadius: 5,
    overflow: 'hidden',
    minHeight: '55px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    padding: '8px',
    outline: 'none',
  };

  // Determine if this is a bank account
  // A bank account has bank_name OR (no address AND not a crypto account)
  const isBankAccount = Boolean(item.bank_name || (!item.address && !item.crypto_type));
  
  // Check if V2 config is enabled and we should show bank currency badge
  const isV2 = isV2Config(bankConfig);
  const showBankCurrencyBadge = isV2 && isBankAccount && item.bank_currency;
  
  const Badge = showBankCurrencyBadge ? (
    // Show flag + currency for V2 config bank accounts
    (() => {
      // Use bank's branch address country code if available, otherwise fall back to currency-based country
      const countryCode = item.branch_address?.country || item.country || getCurrencyCountryCode(item.bank_currency);
      return (
        <div style={{
          paddingLeft: 8,
          paddingRight: 8,
          height: 28.8, // Match CurrencyBadge height (12 * 2.4)
          width: 28.8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative'
        }}>
          {countryCode ? (
            <Flag
              code={countryCode}
              height="24"
              width="24"
              style={{ borderRadius: '50%', objectFit: 'cover' }}
            />
          ) : (
            // Fallback to currency badge if no flag available
            <CurrencyBadge
              style={{ paddingRight: 0, paddingLeft: 0 }}
              text={item.bank_currency?.toUpperCase()}
              radius={12}
            />
          )}
        </div>
      );
    })()
  ) : isBankAccount ? (
    // Show bank icon for V1 config or when no bank_currency
    <div style={{ 
      paddingLeft: 8, 
      paddingRight: 8,
      height: 28.8, // Match CurrencyBadge height (12 * 2.4)
      width: 28.8,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }}>
      <Icon
        icon="AccountBalance"
        size={24}
        color="primary"
        circled={false}
        inverted={true}
        transparent={true}
      />
    </div>
  ) : (
    // Show crypto currency badge for crypto accounts
    <CurrencyBadge
      style={{ paddingRight: 0 }}
      text={getCurrencyCode(currency)}
      currency={currency}
      radius={12}
    />
  );

  return loading ? (
    <View aI="center" h="100%" jC="center">
      <CircularProgress size={32} />
    </View>
  ) : (
    <View
      fD="column"
      w="100%"
      style={viewStyle}
      onClick={disabled ? undefined : onPress}
      onMouseEnter={() => !disabled && !disableHover && setIsHovered(true)}
      onMouseLeave={() => !disabled && !disableHover && setIsHovered(false)}>
      <View
        jC={badgeRightAlign ? 'space-between' : 'flex-start'}
        fD="row"
        aI={'center'}
        gap="0.75"
        w="100%"
        >
        {!badgeRightAlign && Badge}
        <View w="86%">
          {title && (
            <Text 
              s={12} 
              c={disabled ? 'fontLight' : 'fontDark'} 
              style={{ 
                fontWeight: disabled ? 400 : 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
              {title}
            </Text>
          )}
          <Text
            color={disabled ? 'fontLight' : 'primary'}
            s={14}
            style={{
              marginTop: title ? 2 : 0,
              opacity: disabled ? 0.8 : 1,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block'
            }}>
            {accountText}
          </Text>
          {accountText2 && (
            <Text
              style={{
                fontSize: 14,
                marginTop: 2,
                color: disabled ? '#8C8C8C' : undefined,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block'
              }}>
              {accountText2}
            </Text>
          )}
        </View>
        {badgeRightAlign && Badge}
      </View>
      {!badgeRightAlign && showTrustlineError && (
        <View fD="row" aI="center" ph={0.75} mt={0.25}>
          <Icon
            icon="error"
            color="#FF4C6F"
            circled={false}
            style={{ marginRight: 12 }}
          />
          <Text id="stellar_trustline_required" c="#FF4C6F" variant="body2" />
        </View>
      )}
    </View>
  );
}
