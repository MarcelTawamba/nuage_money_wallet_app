import React, { useState, useEffect, useMemo } from 'react';
import { makeStyles } from '@material-ui/core/styles';
import { MenuItem, CircularProgress, IconButton as MuiIconButton, Modal, Paper, TextField, IconButton, Box } from '@material-ui/core';
import { InfoOutlined, Close, FileCopyOutlined } from '@material-ui/icons';
import Skeleton from '@material-ui/lab/Skeleton';
import Flag from 'react-world-flags';

import currencyCountryMap from 'util/currencyCountryMap.json';

import PageTitle from 'components/layout/page/PageTitle';
import PageContent from 'components/layout/page/PageContent';
import PageButtons from 'components/layout/page/PageButtons';
import Text from 'components/outputs/Text';
import { View } from 'components/layout/View';
import Image from 'components/outputs/Image';
import SensitiveText from 'components/outputs/SensitiveText';

import { useCreateVirtualAccount, useUserCurrencies, useUserExchangeRates } from '@nuage/shared/hooks/bridgeAPI';
import { useQuery } from 'react-query';
import { getBankAccountsByFilter, getCompanyCurrencies, getConversionRates } from '@nuage/shared/utils/rehive';
import Big from 'big.js';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { configSettingsSelector } from 'redux/rehive/selectors';
import { authUserSelector } from 'redux/auth/selectors';
import { userTierSelector, companyBankAccountsSelector, conversionRatesSelector } from 'screens/accounts/redux/selectors';
import { concatAddress } from '@nuage/shared/utils/general';
import { 
  getFees
} from 'util/fees';
import { useFetchGroupFees } from '@nuage/shared/hooks/groupAPI';
import { calculateRate } from 'util/rates';

import {
  getAvailableSourceCurrencies,
  getSupportedZonesCount,
  getZoneFeeSubtypes,
  isV2Config,
  checkSwiftAndLocalSupport,
  getZoneForPaymentType
} from 'util/bankConfig';

const useStyles = makeStyles(theme => ({
  sourceSelector: {
    width: '100%',
    maxWidth: 400,
    margin: '0 auto',
    marginTop: theme.spacing(2),
    marginBottom: theme.spacing(3),
    boxSizing: 'border-box',
  },
  currencySelectionContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    width: '100%',
    padding: theme.spacing(0, 2),
    [theme.breakpoints.down('sm')]: {
      padding: theme.spacing(0, 1),
    },
  },
  infoContainer: {
    paddingTop: 32,
    marginBottom: theme.spacing(2),
    width: '100%',
    boxSizing: 'border-box',
    wordBreak: 'break-word',
  },
  modal: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: {
    position: 'relative',
    backgroundColor: theme.palette.background.paper,
    padding: theme.spacing(3),
    maxWidth: 400,
    width: '90%',
    borderRadius: 8,
    outline: 'none',
  },
  infoButton: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  logoContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
  },
  bridgeLogo: {
    display: 'block',
  },
  bankDetailsSection: {
    marginBottom: theme.spacing(3),
    '&:last-child': {
      marginBottom: 0,
    },
    [theme.breakpoints.down('sm')]: {
      marginBottom: theme.spacing(2),
    },
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    color: theme.palette.grey[600],
    marginBottom: theme.spacing(1.5),
    marginTop: theme.spacing(3),
    '&:first-child': {
      marginTop: 0,
    },
  },
  bankDetailItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing(1.5, 0),
    borderBottom: `1px solid ${theme.palette.grey[100]}`,
    '&:last-child': {
      borderBottom: 'none',
      paddingBottom: 0,
    },
    [theme.breakpoints.down('sm')]: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: theme.spacing(1),
      padding: theme.spacing(1.5, 0),
    },
  },
  bankDetailLabel: {
    fontSize: 14,
    color: theme.palette.grey[700],
    fontWeight: 500,
  },
  bankDetailValue: {
    fontSize: 14,
    fontWeight: 600,
    color: theme.palette.text.primary,
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    minWidth: 0,
    justifyContent: 'flex-end', // Right align on desktop
    [theme.breakpoints.down('sm')]: {
      width: '100%',
      justifyContent: 'space-between',
      wordBreak: 'break-all',
      overflowWrap: 'break-word',
      flex: 1,
    },
  },
  copyButton: {
    padding: 4,
    color: theme.palette.grey[500],
    '&:hover': {
      backgroundColor: theme.palette.grey[100],
      color: theme.palette.grey[700],
    },
  },
  referenceHint: {
    fontSize: 12,
    color: theme.palette.grey[600],
    marginTop: theme.spacing(1),
    lineHeight: 1.4,
  },
  contentContainer: {
    padding: theme.spacing(0, 3),
    maxWidth: '100%',
    [theme.breakpoints.down('md')]: {
      padding: theme.spacing(0, 2),
    },
    [theme.breakpoints.down('sm')]: {
      padding: theme.spacing(0, 1),
    },
    [theme.breakpoints.up('lg')]: {
      padding: theme.spacing(0, 4),
      maxWidth: 800,
      margin: '0 auto',
    },
  },
  bankDetailsCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e0e4e7',
    borderRadius: 12,
    padding: theme.spacing(3),
    marginBottom: theme.spacing(3),
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
    [theme.breakpoints.down('sm')]: {
      backgroundColor: 'transparent',
      border: 'none',
      borderRadius: 0,
      padding: 0,
      marginBottom: theme.spacing(2),
      boxShadow: 'none',
    },
  },
  feeWrapper: {
    backgroundColor: '#ffffff',
    border: '1px solid #e0e4e7',
    borderRadius: 12,
    padding: theme.spacing(3),
    marginBottom: theme.spacing(3),
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
    [theme.breakpoints.down('sm')]: {
      backgroundColor: 'transparent',
      border: 'none',
      borderRadius: 0,
      padding: 0,
      marginBottom: theme.spacing(2),
      boxShadow: 'none',
    },
  },
  primaryColor: theme.palette.primary.main,
  exchangeQuoteBackground: theme.palette.primary.main + '0A', // 4% opacity
}));

// Helper function to get country code for currency flag
const getCurrencyCountryCode = (currencyCode) => {
  if (!currencyCode) {
    return null;
  }

  const mappedCode = currencyCountryMap[currencyCode.toUpperCase()];

  return mappedCode || null;
};

/**
 * Helper function to get base currency code for exchange rates
 * Maps stablecoins and crypto currencies to their base fiat equivalents using company currency metadata
 * 
 * @param {Object} currency - The account currency object
 * @param {Object} companyCurrencies - Company currencies response with full metadata
 * @returns {string|null} - Base currency code for exchange rate API (e.g., "USD" for USDC)
 */
const getBaseCurrencyForExchangeRate = (currency, companyCurrencies) => {
  if (!currency) return null;
  
  const currencyCode = currency.code?.toUpperCase();
  
  // Find the full currency metadata from company currencies by matching currency codes
  const companyCurrency = companyCurrencies?.results?.find(
    c => c.code?.toUpperCase() === currencyCode
  );
  
  
  // Check if this is a Bridge-supported crypto currency with metadata
  if (companyCurrency?.metadata?.native_context?.bridge && companyCurrency?.metadata?.native_context?.crypto?.code) {
    const cryptoCode = companyCurrency.metadata.native_context.crypto.code.toUpperCase();
    
    // Map stablecoins to their base fiat currencies for exchange rate API
    switch (cryptoCode) {
      case 'USDC':
      case 'USDT':
      case 'USDP':
      case 'DAI':
      case 'BUSD':
        return 'USD';
      case 'EURC':
      case 'EURS':
        return 'EUR';
      case 'GBPT':
        return 'GBP';
      default:
        // For other crypto currencies (BTC, ETH, etc.), use the crypto code directly
        return cryptoCode;
    }
  }
  
  // Fallback: Pattern-based mapping for common cases when metadata is missing
  // Check for common stablecoin patterns in currency codes
  if (currencyCode?.includes('USDC') || currencyCode?.includes('USDT') || currencyCode?.includes('DAI')) {
    return 'USD';
  }
  if (currencyCode?.includes('EURC') || currencyCode?.includes('EURS')) {
    return 'EUR';
  }
  
  // For non-crypto currencies or currencies without metadata, use the currency code directly
  return currencyCode;
};

export default function OnDemandDepositForm(props) {
  const classes = useStyles();
  const { showToast, currency: accountCurrency } = props;
  const { t } = useTranslation(['common']);

  const [selectedSourceCurrency, setSelectedSourceCurrency] = useState('');
  const [bankAccount, setBankAccount] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [creationError, setCreationError] = useState(false);
  const [hasAttemptedCreation, setHasAttemptedCreation] = useState(false);
  const [showBankAccountFlow, setShowBankAccountFlow] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [isCompanyBankAccount, setIsCompanyBankAccount] = useState(false);
  const [isInternationalPayment, setIsInternationalPayment] = useState(null); // null = not selected, true = international, false = local

  // Company-supplied bank accounts can encode an indicative spread in metadata.
  const indicativePaddingBps = useMemo(() => {
    const paddingConfig = bankAccount?.metadata?.native_context?.indicative_rate_padding_bps;
    const targetCurrencyCode = accountCurrency?.currency?.code;

    if (!paddingConfig || !targetCurrencyCode) {
      return null;
    }

    const perCurrency = paddingConfig.per_currency || {};
    const rawValue = perCurrency[targetCurrencyCode] ?? paddingConfig.default;

    if (rawValue === undefined || rawValue === null) {
      return null;
    }

    const numericValue = typeof rawValue === 'string' ? parseFloat(rawValue) : rawValue;

    return Number.isFinite(numericValue) ? numericValue : null;
  }, [bankAccount, accountCurrency?.currency?.code]);


  // Get bank settings from Redux (same as BankAccountForm)
  const settingsConfig = useSelector(configSettingsSelector);
  const bankConfig = settingsConfig?.bank || {};
  const companyBankAccounts = useSelector(companyBankAccountsSelector);
  const conversionRates = useSelector(conversionRatesSelector);
  // Get user tier for fee calculation
  const userTier = useSelector(userTierSelector);
  
  // Get user for group information
  const user = useSelector(authUserSelector);
  const userGroup = user?.groups?.[0]?.name;
  
  // Get group fees
  const { data: groupFeesData } = useFetchGroupFees(userGroup, settingsConfig?.company, Boolean(userGroup));
  

  // Get supported bridge currencies
  const { data: bridgeCurrencies } = useUserCurrencies();

  // Get company currencies to access full metadata including native_context for exchange rates
  const { data: companyCurrencies, isLoading: companyCurrenciesLoading, error: companyCurrenciesError } = useQuery(
    ['company-currencies', settingsConfig?.company],
    getCompanyCurrencies,
    {
      staleTime: 10 * 60 * 1000, // 10 minutes
      cacheTime: 30 * 60 * 1000, // 30 minutes
      enabled: Boolean(settingsConfig?.company), // Only run when we have a company
    }
  );


  // Get source currency for exchange rate API (bank deposit currency)
  const sourceCurrencyForRate = useMemo(() => {
    return selectedSourceCurrency?.toLowerCase();
  }, [selectedSourceCurrency]);

  const sourceCurrencyUpper = useMemo(() => selectedSourceCurrency?.toUpperCase(), [selectedSourceCurrency]);

  const shouldPollConversionRates = useMemo(() => {
    // Only poll the conversion service when we are showing a company account and the
    // extension is available. User (Bridge) accounts keep polling via useUserExchangeRates.
    if (!isCompanyBankAccount || !conversionRates?.hasConversion) {
      return false;
    }

    if (!sourceCurrencyUpper || !accountCurrency?.currency?.code) {
      return false;
    }

    const targetCurrencyUpper = accountCurrency.currency.code?.toUpperCase();
    if (!targetCurrencyUpper || targetCurrencyUpper === sourceCurrencyUpper) {
      return false;
    }

    return true;
  }, [
    isCompanyBankAccount,
    conversionRates?.hasConversion,
    sourceCurrencyUpper,
    accountCurrency?.currency?.code,
  ]);

  const conversionRateKeys = useMemo(() => {
    if (!shouldPollConversionRates) {
      return null;
    }

    const fromKey = `USD:${sourceCurrencyUpper}`;
    const toKey = `USD:${accountCurrency.currency.code.toUpperCase()}`;
    return `${fromKey},${toKey}`;
  }, [shouldPollConversionRates, sourceCurrencyUpper, accountCurrency?.currency?.code]);

  const {
    data: liveConversionSnapshot,
    isFetching: liveConversionFetching,
  } = useQuery(
    ['company-conversion-rate', conversionRateKeys],
    () => getConversionRates(conversionRateKeys),
    {
      enabled: Boolean(conversionRateKeys),
      staleTime: 60 * 1000,
      cacheTime: 60 * 1000,
      refetchInterval: 60 * 1000,
    }
  );

  const liveConversionRates = useMemo(() => {
    if (!liveConversionSnapshot) {
      return null;
    }

    // Try array format first (legacy format)
    const entries =
      liveConversionSnapshot?.data?.results ||
      liveConversionSnapshot?.data?.data?.results ||
      liveConversionSnapshot?.results;
    
    let ratesMap = {};

    if (Array.isArray(entries) && entries.length) {
      // Handle array format
      ratesMap = entries.reduce((acc, entry) => {
        const key = entry?.key;
        const rateValue = entry?.rate?.rate ?? entry?.rate;

        if (!key || rateValue === undefined || rateValue === null) {
          return acc;
        }

        const numericRate = Number(rateValue);
        if (!Number.isFinite(numericRate) || numericRate <= 0) {
          return acc;
        }

        acc[key] = {
          rate: numericRate,
          created: entry?.rate?.created ?? entry?.created ?? null,
        };
        return acc;
      }, {});
    } else {
      // Handle object format (new format): data.rates = { "USD:ZAR": { rate: "17.24", created: 123 } }
      const ratesObject = liveConversionSnapshot?.data?.rates;
      if (ratesObject && typeof ratesObject === 'object') {
        Object.entries(ratesObject).forEach(([key, rateData]) => {
          const rateValue = rateData?.rate;
          
          if (!key || rateValue === undefined || rateValue === null) {
            return;
          }

          const numericRate = Number(rateValue);
          if (!Number.isFinite(numericRate) || numericRate <= 0) {
            return;
          }

          ratesMap[key] = {
            rate: numericRate,
            created: rateData?.created ?? null,
          };
        });
      }
    }

    return Object.keys(ratesMap).length ? ratesMap : null;
  }, [liveConversionSnapshot]);

  // Get target currency for exchange rate API (account currency mapped to base currency)
  const targetCurrencyForRate = useMemo(() => {
    if (!accountCurrency?.currency) {
      return null;
    }
    
    // If company currencies are still loading, wait for them
    if (companyCurrenciesLoading) {
      return null;
    }
    
    // If we have company currencies, use the metadata approach
    if (companyCurrencies?.results) {
      const baseCurrency = getBaseCurrencyForExchangeRate(accountCurrency.currency, companyCurrencies);
      return baseCurrency?.toLowerCase();
    }
    
    // Fallback: If company currencies are not available, use pattern-based mapping
    const currencyCode = accountCurrency.currency.code?.toUpperCase();
    let fallbackCurrency = currencyCode;
    
    // Apply the same fallback logic as in getBaseCurrencyForExchangeRate
    if (currencyCode?.includes('USDC') || currencyCode?.includes('USDT') || currencyCode?.includes('DAI')) {
      fallbackCurrency = 'USD';
    } else if (currencyCode?.includes('EURC') || currencyCode?.includes('EURS')) {
      fallbackCurrency = 'EUR';
    }
    
    return fallbackCurrency?.toLowerCase();
  }, [accountCurrency?.currency, companyCurrencies, companyCurrenciesLoading, settingsConfig?.company]);

  // Determine if this is a cross-currency deposit requiring exchange rates
  const isCrossCurrencyDeposit = useMemo(() => {
    // Early exit conditions to prevent unnecessary rate fetching
    if (!sourceCurrencyForRate || !targetCurrencyForRate) {
      return false;
    }
    
    // Additional safety check: if source and target are already the same, no conversion needed
    if (sourceCurrencyForRate === targetCurrencyForRate) {
      return false;
    }
    
    // Extra validation: ensure we have valid currency data before determining cross-currency status
    if (!accountCurrency?.currency?.code || !selectedSourceCurrency) {
      return false;
    }
    
    // Compare base currencies: EUR deposit to USDC account (EUR != USD) = cross-currency
    return sourceCurrencyForRate !== targetCurrencyForRate;
  }, [sourceCurrencyForRate, targetCurrencyForRate, companyCurrencies, accountCurrency?.currency?.code, selectedSourceCurrency]);

  // Get exchange rates for cross-currency deposits (e.g., EUR -> USD for USDC account)
  const exchangeRatesEnabled = Boolean(
    bankAccount &&
    !isCompanyBankAccount &&
    isCrossCurrencyDeposit &&
    sourceCurrencyForRate &&
    targetCurrencyForRate &&
    sourceCurrencyForRate !== targetCurrencyForRate
  );
    
    
  const { data: exchangeRates, isLoading: exchangeRatesLoading } = useUserExchangeRates(
    sourceCurrencyForRate, 
    targetCurrencyForRate,
    exchangeRatesEnabled // Only enabled for cross-currency deposits with valid currency codes AND different currencies
  );

  const companyConversionRate = useMemo(() => {
    if (!isCompanyBankAccount) {
      return null;
    }

    const rateSource = liveConversionRates || conversionRates?.rates;
    if (!rateSource) {
      return null;
    }

    if (!sourceCurrencyUpper || !accountCurrency?.currency?.code) {
      return null;
    }

    const fromCode = sourceCurrencyUpper;
    const toCode = accountCurrency.currency.code?.toUpperCase();
    if (!toCode) {
      return null;
    }

    // Direct conversion if same currency
    if (fromCode === toCode) {
      return '1';
    }

    // Try direct rate calculation first
    let rate = calculateRate(fromCode, toCode, rateSource);
    
    // If direct calculation fails, try alternative approaches
    if (!rate || Number.isNaN(rate) || !Number.isFinite(rate) || rate <= 0) {
      // Try inverse lookup - sometimes rates are stored in reverse
      const inverseRate = calculateRate(toCode, fromCode, rateSource);
      if (inverseRate && Number.isFinite(inverseRate) && inverseRate > 0) {
        rate = 1 / inverseRate;
      } else {
        // Try manual USD cross-rate calculation as fallback
        try {
          const fromUsdRate = rateSource[`USD:${fromCode}`]?.rate || rateSource[`USD:${fromCode}`];
          const toUsdRate = rateSource[`USD:${toCode}`]?.rate || rateSource[`USD:${toCode}`];
          
          if (fromUsdRate && toUsdRate && fromUsdRate > 0 && toUsdRate > 0) {
            // Convert from source currency to USD, then to target currency
            rate = toUsdRate / fromUsdRate;
          } else {
            // Try direct key lookup without USD prefix (in case rates are stored differently)
            const directFromRate = rateSource[fromCode]?.rate || rateSource[fromCode];
            const directToRate = rateSource[toCode]?.rate || rateSource[toCode];
            
            if (directFromRate && directToRate) {
              rate = directToRate / directFromRate;
            }
          }
        } catch (error) {
          console.warn('Failed to calculate cross-currency rate:', error);
        }
      }
    }

    if (!rate || Number.isNaN(rate) || !Number.isFinite(rate) || rate <= 0) {
      return null;
    }

    return new Big(rate).toString();
  }, [
    isCompanyBankAccount,
    liveConversionRates,
    conversionRates?.rates,
    sourceCurrencyUpper,
    accountCurrency?.currency?.code,
  ]);

  // Bridge quotes both buy/sell; deposits sell the source currency into the app so we
  // show the sell-side rate (what the user actually receives).
  const baseExchangeRate = isCompanyBankAccount ? companyConversionRate : exchangeRates?.data?.sell_rate;

  const exchangeRateWithPadding = useMemo(() => {
    if (!baseExchangeRate) {
      return baseExchangeRate;
    }

    // Bridge rates do not include the padding metadata so we leave them untouched.
    if (indicativePaddingBps === null || indicativePaddingBps === undefined) {
      return baseExchangeRate;
    }

    try {
      // For deposits, users are SELLING source currency, so padding makes the rate less favorable (subtract)
      const multiplier = new Big(1).minus(new Big(indicativePaddingBps).div(10000));
      return new Big(baseExchangeRate).times(multiplier).toString();
    } catch (error) {
      console.warn('Failed to apply exchange rate padding', error);
      return baseExchangeRate;
    }
  }, [baseExchangeRate, indicativePaddingBps]);

  const formattedPaddingPercentage = useMemo(() => {
    if (!Number.isFinite(indicativePaddingBps)) {
      return null;
    }

    const percentage = new Big(indicativePaddingBps).div(100);
    const isNegative = percentage.lt(0);
    const hasSign = percentage.gt(0) || isNegative;
    const signPrefix = isNegative ? '-' : hasSign ? '+' : '';

    return `${signPrefix}${percentage.abs().toFixed(2)}%`;
  }, [indicativePaddingBps]);

  const exchangeRateLoadingState = isCompanyBankAccount
    ? (liveConversionFetching || conversionRates?.loading) && !companyConversionRate
    : exchangeRatesLoading;

  // Create virtual account mutation
  const createVirtualAccountMutation = useCreateVirtualAccount({
    onSuccess: (data) => {
      setIsGenerating(false);
      setCreationError(false);
      if (data?.data?.bank_account) {
        // Immediately refetch bank accounts to get the new one
        refetchBankAccount();
      }
    },
    onError: (error) => {
      setIsGenerating(false);
      
      // Parse error message from different possible structures
      let errorMessage = 'Unknown error occurred';
      
      if (error?.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error?.response?.data?.non_field_errors?.length > 0) {
        errorMessage = error.response.data.non_field_errors[0];
      } else if (error?.message) {
        errorMessage = error.message;
      } else if (error?.response?.data?.detail) {
        errorMessage = error.response.data.detail;
      }
      
      // Show error in toast
      showToast({ text: errorMessage, variant: 'error' });
      
      // Set user-friendly error message
      setCreationError(true);
    }
  });

  // Check if currency is supported by bridge
  const isSupportedCurrency = useMemo(() => {
    if (!bridgeCurrencies?.data || !accountCurrency?.currency?.code) return false;
    
    // Handle both array and object formats from the API
    let currencies = [];
    if (Array.isArray(bridgeCurrencies.data)) {
      currencies = bridgeCurrencies.data;
    } else if (bridgeCurrencies.data.results && Array.isArray(bridgeCurrencies.data.results)) {
      currencies = bridgeCurrencies.data.results;
    } else if (typeof bridgeCurrencies.data === 'object') {
      currencies = Object.values(bridgeCurrencies.data);
    }
    
    return currencies.some(
      bridgeCurrency => bridgeCurrency.code === accountCurrency.currency.code
    );
  }, [bridgeCurrencies, accountCurrency]);

  // Get available source currencies for deposits
  const availableSourceCurrencies = useMemo(() => {
    if (!accountCurrency?.currency?.code || !bankConfig) return [];
    
    return getAvailableSourceCurrencies(bankConfig, accountCurrency.currency.code, 'deposit');
  }, [accountCurrency, bankConfig]);

  // Get number of supported zones for this currency for deposits
  const supportedZonesCount = useMemo(() => {
    if (!accountCurrency?.currency?.code || !bankConfig) return 0;

    return getSupportedZonesCount(bankConfig, accountCurrency.currency.code, 'deposit');
  }, [accountCurrency, bankConfig]);

  // Check if the selected source currency has both SWIFT and local zones
  const swiftAndLocalSupport = useMemo(() => {
    if (!selectedSourceCurrency || !accountCurrency?.currency?.code || !bankConfig) {
      return { hasSwift: false, hasLocal: false, swiftZone: null, localZones: [] };
    }

    return checkSwiftAndLocalSupport(
      bankConfig,
      accountCurrency.currency.code,
      selectedSourceCurrency,
      'deposit'
    );
  }, [selectedSourceCurrency, accountCurrency, bankConfig]);

  // Determine if we need to show the international payment selector
  const needsInternationalPaymentSelection = swiftAndLocalSupport.hasSwift && swiftAndLocalSupport.hasLocal;

  const matchingCompanyBankAccount = useMemo(() => {
    if (companyBankAccounts?.loading) return null;

    const accounts = companyBankAccounts?.items || [];
    if (!accounts.length) {
      return null;
    }

    const normalizedSourceCurrency = selectedSourceCurrency?.toLowerCase();

    if (normalizedSourceCurrency) {
      const matchByBankCurrency = accounts.find(account =>
        typeof account?.bank_currency === 'string' &&
        account.bank_currency.toLowerCase() === normalizedSourceCurrency
      );
      if (matchByBankCurrency) {
        return matchByBankCurrency;
      }
    }

    // Only fall back to matching by account currency when there is a single available source currency.
    if (availableSourceCurrencies.length > 1) {
      return null;
    }

    const normalizedAccountCurrency = accountCurrency?.currency?.code?.toLowerCase();
    if (!normalizedAccountCurrency) {
      return null;
    }

    return (
      accounts.find(account =>
        Array.isArray(account?.currencies) &&
        account.currencies.some(currency =>
          typeof currency?.code === 'string' &&
          currency.code.toLowerCase() === normalizedAccountCurrency
        )
      ) || null
    );
  }, [
    companyBankAccounts?.items,
    companyBankAccounts?.loading,
    selectedSourceCurrency,
    availableSourceCurrencies,
    accountCurrency?.currency?.code,
  ]);

  // Determine what to show - always show currency selection when there are source currencies available
  const showCurrencySelector = availableSourceCurrencies.length > 0;

  // Determine if we should show the international payment selector
  const showInternationalPaymentSelector = needsInternationalPaymentSelection && isInternationalPayment === null;

  // Track whether user should be able to go back to previous step
  // Show back button when:
  // 1. Multiple currencies are available AND we've selected one, OR
  // 2. We need international payment selection AND we've made a selection
  const shouldShowBackButton = (showCurrencySelector && selectedSourceCurrency) ||
                                (needsInternationalPaymentSelection && isInternationalPayment !== null);

  // Helper function to get the zone for a source currency
  const getZoneForSourceCurrency = (sourceCurrency) => {
    if (!bankConfig || !accountCurrency?.currency?.code || !sourceCurrency) {
      return null;
    }

    // Check if V2 config
    if (!isV2Config(bankConfig)) {
      return null;
    }

    // If we need international payment selection, ONLY return a zone if user has made a choice
    if (needsInternationalPaymentSelection) {
      if (isInternationalPayment === null) {
        return null; // Don't return any zone until user selects payment type
      }
      return getZoneForPaymentType(
        bankConfig,
        accountCurrency.currency.code,
        sourceCurrency,
        isInternationalPayment,
        'deposit'
      );
    }

    // Get currency support with action overrides
    let support = bankConfig.currencySupport?.[accountCurrency.currency.code];

    // Apply deposit action overrides if specified
    if (bankConfig.actionOverrides?.deposit?.currencySupport?.[accountCurrency.currency.code]) {
      support = bankConfig.actionOverrides.deposit.currencySupport[accountCurrency.currency.code];
    }

    if (!support || !support.zones) {
      return null;
    }

    // Find the zone that includes this source currency
    for (const zone of support.zones) {
      const zoneCurrencies = bankConfig.zoneDefaultCurrencies?.[zone] || [];
      if (zoneCurrencies.includes(sourceCurrency.toUpperCase())) {
        return zone;
      }
    }

    return null;
  };

  // Calculate deposit fees
  const depositFees = useMemo(() => {
    if (!accountCurrency?.currency) return [];

    // Determine the correct fee subtypes based on bank currency (source currency)
    let feeSubtypes = ['deposit_bank']; // default

    // Determine which currency to use for fee lookup
    const currencyForFees = selectedSourceCurrency ||
      (availableSourceCurrencies.length === 1 ? availableSourceCurrencies[0] : null);

    if (currencyForFees) {
      // Try to get zone from V2 config
      const zone = getZoneForSourceCurrency(currencyForFees);

      if (zone && bankConfig) {
        // ============================================================================
        // MULTI-ZONE SUPPORT: Determine if we need to show fees from multiple zones
        // ============================================================================
        // When displaying fees for deposit forms, users need to see ALL applicable fees
        // for a currency in certain situations:
        // 1. Currency supports multiple local zones (e.g., USD with ACH + WIRE)
        // 2. User hasn't been asked to choose between international vs local yet
        //
        // However, if the user has already selected a specific payment type or zone,
        // we should only show fees for that specific zone.
        // ============================================================================
        const upperCurrency = currencyForFees.toUpperCase();
        const support = bankConfig.currencySupport?.[accountCurrency.currency.code];
        const actionSupport = bankConfig.actionOverrides?.deposit?.currencySupport?.[accountCurrency.currency.code];
        const zones = (actionSupport || support)?.zones || [];

        // Check if we should show multiple zone fees
        const shouldShowMultipleZones = isV2Config(bankConfig) &&
                                        zones.length > 1 &&
                                        !needsInternationalPaymentSelection &&
                                        isInternationalPayment === null;

        if (shouldShowMultipleZones) {
          // Multiple zones exist and user hasn't been asked to choose yet
          // Show fees from all relevant zones (excluding SWIFT/international)
          const allSubtypes = new Set();
          zones.forEach(z => {
            const zoneCurrencies = bankConfig.zoneDefaultCurrencies?.[z] || [];
            // Only include zones that support the selected currency, but exclude SWIFT for initial display
            if (zoneCurrencies.includes(upperCurrency) && z.toUpperCase() !== 'SWIFT') {
              const subtypes = getZoneFeeSubtypes(bankConfig, z, 'deposit');
              if (subtypes && subtypes.length > 0) {
                subtypes.forEach(st => allSubtypes.add(st));
              } else {
                // Fallback for zones without config
                if (z === 'ACH') allSubtypes.add('deposit_ach_push');
                if (z === 'WIRE') allSubtypes.add('deposit_wire');
              }
            }
          });
          if (allSubtypes.size > 0) {
            feeSubtypes = Array.from(allSubtypes);
          }
        } else if (needsInternationalPaymentSelection && isInternationalPayment === false) {
          // User explicitly selected LOCAL payment - show ALL local zone fees
          const allSubtypes = new Set();
          const localZones = swiftAndLocalSupport.localZones || [];
          localZones.forEach(localZone => {
            const zoneCurrencies = bankConfig.zoneDefaultCurrencies?.[localZone] || [];
            // Only include zones that support the selected currency
            if (zoneCurrencies.includes(upperCurrency)) {
              const subtypes = getZoneFeeSubtypes(bankConfig, localZone, 'deposit');
              if (subtypes && subtypes.length > 0) {
                subtypes.forEach(st => allSubtypes.add(st));
              } else {
                // Fallback for zones without config
                if (localZone === 'ACH') allSubtypes.add('deposit_ach_push');
                if (localZone === 'WIRE') allSubtypes.add('deposit_wire');
              }
            }
          });
          if (allSubtypes.size > 0) {
            feeSubtypes = Array.from(allSubtypes);
          }
        } else {
          // Single zone selected or user selected international payment
          // Use the zone that was already determined by getZoneForSourceCurrency
          const zoneSubtypes = getZoneFeeSubtypes(bankConfig, zone, 'deposit');

          if (zoneSubtypes && zoneSubtypes.length > 0) {
            // PREFERRED: Use fee subtypes from bankConfig.zoneSubtypes.deposit[zone]
            feeSubtypes = zoneSubtypes;
          } else {
            // ============================================================================
            // TRANSITION FALLBACK: Hardcoded zone-to-subtype mapping
            // ============================================================================
            // For V2 companies that haven't yet added zoneSubtypes.deposit configuration,
            // we fall back to hardcoded mappings for common zones.
            //
            // TODO: Remove this fallback once all companies have updated their bank
            // configs to include zoneSubtypes.deposit configuration.
            //
            // Companies should add to their config:
            // {
            //   "zoneSubtypes": {
            //     "deposit": {
            //       "ACH": ["deposit_ach_push"],
            //       "WIRE": ["deposit_wire"],
            //       "SEPA": ["deposit_sepa"],
            //       "SPEI": ["deposit_spei"],
            //       "SWIFT": ["receive_deposit_manual"]
            //     }
            //   }
            // }
            // ============================================================================
            switch (zone) {
              case 'ACH':
                feeSubtypes = ['deposit_ach_push'];
                break;
              case 'WIRE':
                feeSubtypes = ['deposit_wire'];
                break;
              case 'SEPA':
                feeSubtypes = ['deposit_sepa'];
                break;
              case 'SPEI':
                feeSubtypes = ['deposit_spei'];
                break;
              case 'SWIFT':
                feeSubtypes = ['receive_deposit_manual'];
                break;
              default:
                // For unknown zones, keep default 'deposit_bank'
                feeSubtypes = ['deposit_bank'];
                break;
            }
          }
        }
      } else {
        // ============================================================================
        // V1 CONFIG FALLBACK: For companies still using V1 bank configuration
        // ============================================================================
        // This ensures V1 configs continue to work during the V1 → V2 migration.
        // TODO: Remove once all companies have migrated to V2 config.
        // ============================================================================
        const upperCurrency = currencyForFees.toUpperCase();
        if (upperCurrency === 'USD') {
          feeSubtypes = ['deposit_ach_push', 'deposit_wire'];
        } else if (upperCurrency === 'EUR') {
          feeSubtypes = ['deposit_sepa'];
        } else if (upperCurrency === 'MXN') {
          feeSubtypes = ['deposit_spei'];
        }
      }
    }
    
    // Ensure groupFees is always an array - handle nested results structure
    let groupFees = [];
    if (Array.isArray(groupFeesData?.data)) {
      groupFees = groupFeesData.data;
    } else if (Array.isArray(groupFeesData?.data?.results)) {
      groupFees = groupFeesData.data.results;
    }
    
    // Get fees for all relevant subtypes
    let allFees = [];
    
    feeSubtypes.forEach(feeSubtype => {
      const feesForSubtype = getFees(
        userTier?.items?.[0]?.fees || [], // tierFees - get from first tier item
        feeSubtype,
        accountCurrency.currency,
        [], // accountFees - empty array for now
        groupFees // groupFees - guaranteed to be an array
      );
      allFees = [...allFees, ...feesForSubtype];
    });
    
    const fees = allFees;
    
    
    // Handle both tier fees and group fees
    if (fees.length > 0) {
      return fees; // getFees worked correctly
    }
    
    // Fallback: direct filter on group fees if getFees didn't find anything
    const groupFeeFallback = groupFees.filter(fee => 
      fee.currency === accountCurrency?.currency?.code && 
      feeSubtypes.includes(fee.subtype) && 
      fee.tx_type === 'credit'
    );
    
    // Fallback: direct filter on tier fees if available
    const tierFeeFallback = (userTier?.items?.[0]?.fees || []).filter(fee => 
      fee.currency === accountCurrency?.currency?.code && 
      feeSubtypes.includes(fee.subtype) && 
      fee.tx_type === 'credit'
    );

    return groupFeeFallback.length > 0 ? groupFeeFallback :
           tierFeeFallback.length > 0 ? tierFeeFallback :
           fees;
  }, [
    userTier?.items?.[0]?.fees,
    accountCurrency?.currency,
    groupFeesData?.data,
    selectedSourceCurrency,
    availableSourceCurrencies,
    bankConfig,
    isInternationalPayment,
    needsInternationalPaymentSelection,
    swiftAndLocalSupport
  ]);

  // Compute the target zone early so it can be part of the query key
  const targetZoneForQuery = useMemo(() => {
    if (!needsInternationalPaymentSelection || isInternationalPayment === null) {
      return null;
    }
    return getZoneForPaymentType(
      bankConfig,
      accountCurrency?.currency?.code,
      selectedSourceCurrency,
      isInternationalPayment,
      'deposit'
    );
  }, [needsInternationalPaymentSelection, isInternationalPayment, bankConfig, accountCurrency?.currency?.code, selectedSourceCurrency]);

  // Query for existing bank account
  const {
    data: userBankAccounts,
    isLoading: loadingUserBankAccounts,
    refetch: refetchBankAccount,
  } = useQuery(
    [accountCurrency?.currency?.code, props.account, selectedSourceCurrency, isInternationalPayment, targetZoneForQuery, 'bridge-deposit-bank-accounts'],
    async () => {
      // Check if there's already a bank account for this currency/account combination
      const response = await getBankAccountsByFilter('action=deposit');

      // Use the pre-computed target zone
      const targetZone = targetZoneForQuery;

      const filteredAccounts = response?.data?.filter(bankAccount => {
        const accountCurrencyMatch = bankAccount.account_currencies?.some(
          accCurr => {
            return accCurr.account.reference === props.account &&
                   accCurr.currency.code === accountCurrency?.currency?.code;
          }
        );

        // Check if the bank account matches the selected source currency using bank_currency field
        // Always match on bank_currency regardless of zone count since we want currency-specific accounts
        let sourceCurrencyMatch = false;

        if (selectedSourceCurrency) {
          // Primary matching: Use bank_currency if available
          if (bankAccount.bank_currency) {
            sourceCurrencyMatch = bankAccount.bank_currency.toLowerCase() === selectedSourceCurrency.toLowerCase();
          } else {
            // LEGACY CASE: Handle old bank accounts without bank_currency set
            // For legacy accounts, infer bank currency from account currency code
            // e.g., USDC_SOL_BRIDGE -> USD, EURC_SOL_BRIDGE -> EUR
            const accountCurrency = bankAccount.account_currencies?.[0]?.currency?.code?.toUpperCase();
            if (accountCurrency) {
              let inferredBankCurrency = null;

              if (accountCurrency.includes('USDC')) {
                inferredBankCurrency = 'USD';
              } else if (accountCurrency.includes('EURC')) {
                inferredBankCurrency = 'EUR';
              }
              // Add more currency mappings as needed for other legacy cases

              if (inferredBankCurrency) {
                sourceCurrencyMatch = inferredBankCurrency.toLowerCase() === selectedSourceCurrency.toLowerCase();
              }
            }
          }
        } else {
          // For single zone, always match since currency selection is auto-handled
          sourceCurrencyMatch = supportedZonesCount === 1;
        }

        // If we need to filter by zone (for international vs local), check the bank account zone
        let zoneMatch = true;
        if (targetZone) {
          const bankAccountZone = bankAccount.metadata?.native_context?.zone;
          const targetZoneUpper = targetZone.toUpperCase();

          // For SWIFT/WIRE zones: Require explicit zone metadata match
          // This ensures we only show SWIFT accounts when user selects "International Payment"
          if (targetZoneUpper === 'SWIFT' || targetZoneUpper === 'WIRE') {
            if (bankAccountZone) {
              zoneMatch = bankAccountZone.toUpperCase() === targetZoneUpper;
            } else {
              // Bank account has no zone metadata, so it's not a SWIFT account
              zoneMatch = false;
            }
          } else {
            // For local zones (ACH, SEPA, SPEI, etc.): Match if zone matches OR if no zone metadata exists
            // This handles legacy bank accounts that don't have zone metadata set
            if (bankAccountZone) {
              zoneMatch = bankAccountZone.toUpperCase() === targetZoneUpper;
            } else {
              // Bank account has no zone metadata, assume it's a local account (legacy)
              zoneMatch = true;
            }
          }
        }

        return accountCurrencyMatch && sourceCurrencyMatch && zoneMatch;
      });

      return { data: filteredAccounts };
    },
    {
      enabled: Boolean(
        accountCurrency?.currency?.code &&
        props.account &&
        isSupportedCurrency &&
        // Don't query until payment type is selected if needed
        (!needsInternationalPaymentSelection || isInternationalPayment !== null)
      ),
      staleTime: isGenerating ? 0 : 60000, // No stale time when generating, otherwise 1 minute
      cacheTime: 5 * 60 * 1000, // 5 minutes cache
      refetchInterval: isGenerating ? 2000 : false, // Poll every 2 seconds when generating, otherwise don't poll
      refetchIntervalInBackground: false, // Don't poll in background
      refetchOnWindowFocus: !isGenerating, // Don't refetch on focus when generating to avoid conflicts
    },
  );

  // No auto-selection - user must always manually select a currency
  // This ensures user is aware of which currency they're depositing from
  useEffect(() => {
    // Clear currency selection when available currencies change (e.g., account switch)
    if (selectedSourceCurrency && !availableSourceCurrencies.includes(selectedSourceCurrency)) {
      setSelectedSourceCurrency('');
    }
  }, [availableSourceCurrencies, selectedSourceCurrency]);

  // Reset bank account flow when currency or account changes to start fresh
  useEffect(() => {
    setShowBankAccountFlow(false);
    setBankAccount(null);
    setHasAttemptedCreation(false);
    setCreationError(false);
    setIsGenerating(false);
    setIsInternationalPayment(null);
  }, [accountCurrency?.currency?.code, props.account]);

  // Reset international payment selection when source currency changes
  useEffect(() => {
    if (selectedSourceCurrency) {
      setIsInternationalPayment(null);
    }
  }, [selectedSourceCurrency]);

  // Auto-create virtual account when conditions are right
  useEffect(() => {
    // Don't do anything if query hasn't returned data yet (even if not loading)
    if (!userBankAccounts) {
      return;
    }
    
    // Don't do anything if we've already attempted creation
    if (hasAttemptedCreation) {
      return;
    }
    
    // Check if we found existing bank accounts
    const foundBankAccounts = userBankAccounts?.data?.length || 0;
    
    // Determine if we should attempt auto-creation
    const shouldAttemptCreation = (
      selectedSourceCurrency && // Have source currency selected (auto-proceed for multi-zone)
      foundBankAccounts === 0 && // No existing accounts found by query
      !isGenerating && // Not currently creating
      accountCurrency?.id && // Have account currency
      !createVirtualAccountMutation.isLoading && // Not currently processing mutation
      !matchingCompanyBankAccount && // Skip creation when a matching company bank account exists
      !companyBankAccounts?.loading && // Wait for company accounts to finish loading
      (!needsInternationalPaymentSelection || isInternationalPayment !== null) // Wait for international payment selection if needed
    );
    
    if (shouldAttemptCreation) {
      setHasAttemptedCreation(true);
      // Only set showBankAccountFlow if we don't need international payment selection
      // or if the user has already made that selection
      if (!needsInternationalPaymentSelection || isInternationalPayment !== null) {
        setShowBankAccountFlow(true); // Set this to trigger the creation flow
      }
      handleCreateVirtualAccount();
    }
  }, [
    // Core dependencies - depend on query data, not loading state
    userBankAccounts,         // Wait for query data (not just loading)
    hasAttemptedCreation,     // Prevent re-attempts

    // Trigger dependencies
    selectedSourceCurrency,   // Currency selection is ready
    isInternationalPayment,   // International payment selection is ready (if needed)

    // Safety dependencies
    isGenerating,
    accountCurrency?.id,
    createVirtualAccountMutation.isLoading,
    matchingCompanyBankAccount,
    companyBankAccounts?.loading,
    needsInternationalPaymentSelection,

    // Remove bankAccount from dependencies to avoid conflicts with setBankAccount effect
  ]);

  const handleCreateVirtualAccount = () => {
    if (!selectedSourceCurrency || !accountCurrency?.id) return;

    setIsGenerating(true);
    setCreationError(false);

    // Determine the zone to use for account creation
    const zone = getZoneForSourceCurrency(selectedSourceCurrency);

    // Build the request payload
    const payload = {
      account: props.account,
      currency: accountCurrency.currency.code,
      source_currency: selectedSourceCurrency.toLowerCase()
    };

    // Add zone if available (this helps Bridge API create the right type of account)
    if (zone) {
      payload.zone = zone;
    }

    // Use mutateAsync to get a promise we can handle directly
    createVirtualAccountMutation.mutateAsync(payload).then((data) => {
      // Check if the response actually indicates an error
      if (data?.status === 'error') {
        setIsGenerating(false);
        setCreationError(true);
        
        const errorMessage = data?.message || 'Unknown error occurred';
        showToast({ text: errorMessage, variant: 'error' });
        return;
      }
      
      // Actual success
      setIsGenerating(false);
      setCreationError(false);
      if (data?.data?.bank_account) {
        refetchBankAccount();
      }
    }).catch((error) => {
      setIsGenerating(false);
      setCreationError(true);
      
      let errorMessage = 'Unknown error occurred';
      if (error?.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error?.response?.data?.non_field_errors?.length > 0) {
        errorMessage = error.response.data.non_field_errors[0];
      } else if (error?.message) {
        errorMessage = error.message;
      } else if (error?.response?.data?.detail) {
        errorMessage = error.response.data.detail;
      }
      
      showToast({ text: errorMessage, variant: 'error' });
    });
  };

  const handleRetryCreation = () => {
    setCreationError(false);
    setHasAttemptedCreation(false); // Allow retry
    handleCreateVirtualAccount();
  };

  const handleBackToCurrencySelector = () => {
    // If we're showing bank details and need international payment selection, go back to that step
    if (needsInternationalPaymentSelection && isInternationalPayment !== null) {
      setIsInternationalPayment(null);
      setBankAccount(null);
      setHasAttemptedCreation(false);
      setCreationError(false);
      setIsGenerating(false);
      setShowBankAccountFlow(false);
    } else {
      // Otherwise go back to currency selection
      setShowBankAccountFlow(false);
      setSelectedSourceCurrency('');
      setBankAccount(null);
      setHasAttemptedCreation(false);
      setCreationError(false);
      setIsGenerating(false);
      setIsInternationalPayment(null);
    }
  };


  // Set bank account when data loads (always set if found to prevent duplicate creation)
  useEffect(() => {
    if (userBankAccounts?.data && userBankAccounts.data.length > 0) {
      const userAccount = userBankAccounts.data[0];
      if (bankAccount !== userAccount) {
        setBankAccount(userAccount);
      }
      if (isCompanyBankAccount) {
        setIsCompanyBankAccount(false);
      }
      return;
    }

    if (!loadingUserBankAccounts && matchingCompanyBankAccount) {
      if (bankAccount !== matchingCompanyBankAccount) {
        setBankAccount(matchingCompanyBankAccount);
      }
      if (!isCompanyBankAccount) {
        setIsCompanyBankAccount(true);
      }
      return;
    }

    if (!loadingUserBankAccounts && bankAccount !== null) {
      setBankAccount(null);
      if (isCompanyBankAccount) {
        setIsCompanyBankAccount(false);
      }
    }
  }, [
    userBankAccounts,
    loadingUserBankAccounts,
    matchingCompanyBankAccount,
    bankAccount,
    isCompanyBankAccount,
  ]);


  // Determine what to show
  // Don't show existing bank account until payment type is selected (if needed)
  // AND wait for the zone-filtered query to complete to prevent flashing wrong bank details
  const hasExistingBankAccount = Boolean(bankAccount) &&
    (!needsInternationalPaymentSelection || isInternationalPayment !== null) &&
    !loadingUserBankAccounts;

  // Treat bank accounts that only provide a `company_name` owner as company accounts.
  const ownerLooksLikeCompany = useMemo(() => {
    if (!bankAccount?.owner) return false;
    const owner = bankAccount.owner;
    if (!owner.company_name) return false;
    const hasPersonalName = Boolean(owner.full_name || owner.first_name || owner.last_name);
    return !hasPersonalName;
  }, [bankAccount?.owner]);

  // Company-owned accounts require a reference for reconciliation, so surface it whenever available.
  const shouldShowAccountReference = useMemo(() => {
    if (!props.account) return false;

    return Boolean(isCompanyBankAccount || ownerLooksLikeCompany);
  }, [
    isCompanyBankAccount,
    ownerLooksLikeCompany,
    props.account,
  ]);

  // Get currency-specific deposit information
  const getCurrencySpecificDepositInfo = (currencyCode) => {
    switch (currencyCode?.toUpperCase()) {
      case 'EUR':
        return {
          title: 'Your European Bank Account',
          description: `Use this dedicated European bank account to deposit funds that will be automatically converted to ${accountCurrency?.currency?.display_code || accountCurrency?.currency?.code || 'your account currency'}. SEPA transfers are supported and typically take 1-2 business days.`,
          additionalInfo: '',
        };
      case 'USD':
        return {
          title: 'Your US Bank Account',
          description: `Use this dedicated US bank account to deposit funds that will be automatically converted to ${accountCurrency?.currency?.display_code || accountCurrency?.currency?.code || 'your account currency'}. ACH transfers and wire transfers are supported.`,
          additionalInfo: '',
        };
      case 'MXN':
        return {
          title: 'Your Mexican Bank Account',
          description: `Use this dedicated Mexican bank account to deposit funds that will be automatically converted to ${accountCurrency?.currency?.display_code || accountCurrency?.currency?.code || 'your account currency'}. SPEI transfers are supported and typically process within minutes.`,
          additionalInfo: '',
        };
      default:
        return {
          title: 'Your Bank Account',
          description: t('bridge_deposit_bank_account_info', { 
            token: accountCurrency?.currency?.description || accountCurrency?.currency?.code || '' 
          }),
          additionalInfo: t('bridge_deposit_security_info'),
        };
    }
  };

  const currencyInfo = getCurrencySpecificDepositInfo(selectedSourceCurrency);

  // Helper function to format exchange rate (shared between components)
  // Always show rate >= 1 by flipping currencies if needed
  const formatExchangeRate = (rate) => {
    if (!rate) return 'Rate unavailable';
    
    const rateValue = new Big(rate);
    const displaySourceCurrency = selectedSourceCurrency?.toUpperCase();
    const displayTargetCurrency = accountCurrency?.currency?.display_code || accountCurrency?.currency?.code;
    
    // If rate is less than 1, flip it to show the inverse
    if (rateValue.lt(1)) {
      const inverseRate = new Big(1).div(rateValue);
      const formattedRate = inverseRate.toFixed(Math.min(6, Math.max(2, inverseRate.toString().split('.')[1]?.length || 2)));
      return `1 ${displayTargetCurrency?.toUpperCase()} = ${formattedRate} ${displaySourceCurrency}`;
    } else {
      const formattedRate = rateValue.toFixed(Math.min(6, Math.max(2, rateValue.toString().split('.')[1]?.length || 2)));
      return `1 ${displaySourceCurrency} = ${formattedRate} ${displayTargetCurrency?.toUpperCase()}`;
    }
  };

  // Fee indication component - shows what fees apply to deposits
  const FeeDisplay = () => {
    // Helper function to format a single fee
    const formatFee = (fee) => {
      if (!fee) return 'Free';
      
      const fixedValue = fee.value || fee.fixed || 0;
      
      if (fee.percentage && fixedValue > 0) {
        const fixedAmount = fixedValue / (10 ** (accountCurrency.currency.divisibility || 2));
        return `${fee.percentage}% + ${accountCurrency.currency.symbol}${fixedAmount}`;
      } else if (fee.percentage) {
        return `${fee.percentage}%`;
      } else if (fixedValue > 0) {
        const fixedAmount = fixedValue / (10 ** (accountCurrency.currency.divisibility || 2));
        return `${accountCurrency.currency.symbol}${fixedAmount}`;
      }
      return 'Free';
    };



    // Display all fees found, regardless of currency
    // This ensures fees for all zones (ACH, WIRE, SWIFT, SEPA, etc.) are shown
    // Helper function to check if fee is actually configured (not free)
    const hasFee = (fee) => {
      if (!fee) return false;
      const fixedValue = fee.value || fee.fixed || 0;
      return fee.percentage > 0 || fixedValue > 0;
    };

    // Helper function to get label for a fee based on subtype
    const getFeeLabel = (fee) => {
      const subtype = fee?.subtype || '';

      // Handle common deposit fee subtypes
      if (subtype === 'deposit_sepa') return 'SEPA Transfer';
      if (subtype === 'deposit_spei') return 'SPEI Transfer';
      if (subtype === 'deposit_ach_push') return 'ACH Transfer';
      if (subtype === 'deposit_wire') return 'Wire Transfer';
      if (subtype === 'deposit_beac' || subtype === 'receive_deposit_beac') return 'BEAC Transfer';
      if (subtype === 'receive_deposit_manual' || subtype === 'receive_deposit_swift') return 'SWIFT Transfer';
      if (subtype.includes('manual')) return 'Manual Deposit';

      // Format fee name if available: replace underscores with spaces and capitalize each word
      if (fee?.name) {
        return fee.name
          .split('_')
          .map(word => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ');
      }

      return 'Deposit Fee';
    };

    // Filter to only fees that have actual charges
    const feesToShow = depositFees.filter(hasFee);

    // Don't show fees section if no fees are configured
    if (feesToShow.length === 0) {
      return null;
    }

    return (
      <div className={classes.feeWrapper}>
        <div className={classes.sectionTitle}>
          <Text>Fees</Text>
        </div>
        {feesToShow.map((fee, index) => (
          <div key={fee.id || index} className={classes.bankDetailItem}>
            <span className={classes.bankDetailLabel}>{getFeeLabel(fee)}</span>
            <span className={classes.bankDetailValue}>{formatFee(fee)}</span>
          </div>
        ))}
      </div>
    );
  };

  // Exchange Rate Display Component
  const ExchangeRateDisplay = () => {
    if (!isCrossCurrencyDeposit) return null;

    return (
      <div className={classes.feeWrapper}>
        <div className={classes.sectionTitle}>
          <Text>Exchange Rate</Text>
        </div>
        <div className={classes.bankDetailItem}>
          <span className={classes.bankDetailLabel}>
            {formattedPaddingPercentage ? 'Indicative Rate*' : 'Current Rate*'}
          </span>
          <span className={classes.bankDetailValue}>
            {exchangeRateLoadingState ? (
              <CircularProgress size={16} />
            ) : (
              formatExchangeRate(exchangeRateWithPadding)
            )}
          </span>
        </div>
        {/* Rate disclaimer */}
        <div style={{ 
          marginTop: 16, 
          padding: '12px 16px', 
          backgroundColor: '#f8f9fa', 
          borderRadius: 8, 
          border: '1px solid #e9ecef' 
        }}>
          <Text style={{ 
            fontSize: 11, 
            color: '#6c757d', 
            lineHeight: 1.4,
            fontWeight: 400 
          }}>
            *Indicative rate only. The actual exchange rate applied to your deposit may differ and will be determined at the time of processing. Rate includes all exchange fees and fluctuates based on market conditions.
          </Text>
        </div>
      </div>
    );
  };

  // Info Modal Component
  const InfoModal = () => (
    <Modal
      open={infoModalOpen}
      onClose={() => setInfoModalOpen(false)}
      className={classes.modal}
    >
      <Paper className={classes.modalContent}>
        <MuiIconButton
          className={classes.infoButton}
          size="small"
          onClick={() => setInfoModalOpen(false)}
        >
          <Close />
        </MuiIconButton>
        <Text variant="h6" style={{ marginBottom: 8 }}>{currencyInfo.title}</Text>
        
        <div className={classes.logoContainer} style={{ marginBottom: 24 }}>
          <Text variant="body2" color="textSecondary" style={{ textAlign: 'center', width: '100%' }}>Powered by</Text>
          <Image
            src="/images/bridge-logo.svg"
            className={classes.bridgeLogo}
            alt="Bridge Logo"
            width={160}
            height={42}
            style={{ objectFit: 'contain' }}
          />
        </div>

        <Text variant="body2" style={{ marginBottom: 16, lineHeight: 1.5 }}>
          {currencyInfo.description}
        </Text>

        <Text variant="body2" color="textSecondary" style={{ lineHeight: 1.5 }}>
          {currencyInfo.additionalInfo}
        </Text>
      </Paper>
    </Modal>
  );

  // Show loading while bank account state is still being determined
  // Show skeleton when:
  // 1. We're actively loading bank accounts AND showing bank account flow, OR
  // 2. We're loading after international payment selection (waiting for zone-filtered results)
  const shouldShowLoadingSkeleton = (loadingUserBankAccounts || !userBankAccounts) &&
    (showBankAccountFlow || (needsInternationalPaymentSelection && isInternationalPayment !== null && selectedSourceCurrency));

  if (shouldShowLoadingSkeleton) {
    return (
      <React.Fragment>
        <PageTitle
          titleId="deposit_funds"
          back={shouldShowBackButton}
          handleBack={handleBackToCurrencySelector}
        />
        <PageContent>
          <div className={classes.contentContainer}>
            <div className={classes.bankDetailsCard}>
              {/* Section title skeleton */}
              <Skeleton variant="text" width="30%" height={24} style={{ marginBottom: 24 }} />

              {/* Bank detail items skeleton */}
              {[...Array(6)].map((_, index) => (
                <div key={index} className={classes.bankDetailItem}>
                  <Skeleton variant="text" width="35%" height={20} />
                  <Skeleton variant="text" width="45%" height={20} />
                </div>
              ))}
            </div>

            {/* Fees section skeleton */}
            <div className={classes.feeWrapper}>
              <Skeleton variant="text" width="20%" height={24} style={{ marginBottom: 24 }} />
              <div className={classes.bankDetailItem}>
                <Skeleton variant="text" width="40%" height={20} />
                <Skeleton variant="text" width="25%" height={20} />
              </div>
            </div>
          </div>
        </PageContent>
      </React.Fragment>
    );
  }

  if (!isSupportedCurrency) {
    return (
      <React.Fragment>
        <PageTitle titleId="deposit_funds" />
        <PageContent>
        <div className={classes.contentContainer}>
          <div className={classes.contentContainer}>
          <Box className={classes.container}>
            <Text tA="center" id="bridge_deposit_currency_not_supported" />
          </Box>
          </div>
          </div>
      </PageContent>
      </React.Fragment>
    );
  }

  if (hasExistingBankAccount) {
    // Show existing bank account details, respecting hideFields configuration
    const hideFields = bankConfig.hideFields || [];
    
    // Format owner name
    const ownerName = bankAccount.owner ? (
      bankAccount.owner.full_name || 
      (bankAccount.owner.first_name || bankAccount.owner.last_name ? 
        `${bankAccount.owner.first_name || ''} ${bankAccount.owner.middle_name ? bankAccount.owner.middle_name + ' ' : ''}${bankAccount.owner.last_name || ''}`.trim() : 
        bankAccount.owner.company_name || '')
    ) : '';
    
    // Format owner address
    const ownerAddress = bankAccount.owner ? (
      bankAccount.owner.address_text || 
      (bankAccount.owner.address ? concatAddress(bankAccount.owner.address) : '')
    ) : '';

    // Create display fields array following fintech best practices
    // Order: Account holder info → Primary identifiers → Bank info → Technical codes
    const outputItems = [];
    
    // 1. Account holder information (most important for user verification)
    if (ownerName && !hideFields.includes('owner_name')) {
      outputItems.push({
        label: t('account_holder'),
        value: ownerName,
        copy: true,
        onCopy: () => showToast(t('account_number_copied'), 'success'),
      });
    }
    
    // 2. Primary account identifiers (what users need most)
    if (bankAccount.iban && !hideFields.includes('iban')) {
      outputItems.push({
        label: t('iban'),
        value: bankAccount.iban,
        copy: true,
        onCopy: () => showToast(t('iban_copied'), 'success'),
        sensitive: true,
        maskMode: 'dots',
        showLastDigits: 4
      });
    }
    
    if (bankAccount.number && !hideFields.includes('account_number')) {
      outputItems.push({
        label: t('account_number'),
        value: bankAccount.number,
        copy: true,
        onCopy: () => showToast(t('account_number_copied'), 'success'),
        sensitive: true,
        maskMode: 'dots',
        showLastDigits: 4
      });
    }
    
    if (bankAccount.routing_number && !hideFields.includes('routing_number')) {
      outputItems.push({
        label: t('routing_number'),
        value: bankAccount.routing_number,
        copy: true,
        onCopy: () => showToast(t('routing_number_copied'), 'success'),
        sensitive: true,
        maskMode: 'dots',
        showLastDigits: 4
      });
    }
    
    // 3. Account details
    if (bankAccount.type && !hideFields.includes('account_type')) {
      outputItems.push({
        label: t('account_type'),
        value: bankAccount.type,
      });
    }
    
    // 4. Bank information
    if (bankAccount.bank_name && !hideFields.includes('bank_name')) {
      outputItems.push({
        label: t('bank_name'),
        value: bankAccount.bank_name,
      });
    }
    
    if (bankAccount.swift && !hideFields.includes('swift')) {
      outputItems.push({
        label: t('swift'),
        value: bankAccount.swift,
        copy: true,
      });
    }
    
    if (bankAccount.bic && !hideFields.includes('bic')) {
      outputItems.push({
        label: t('bic'),
        value: bankAccount.bic,
        copy: true,
      });
    }
    
    // 5. Addresses (least frequently needed)
    if (bankAccount.branch_address_text && !hideFields.includes('branch_address')) {
      outputItems.push({
        label: t('branch_address'),
        value: bankAccount.branch_address_text,
      });
    }
    
    if (ownerAddress && !hideFields.includes('owner_address')) {
      outputItems.push({
        label: t('owner_address'),
        value: ownerAddress,
      });
    }

    return (
      <React.Fragment>
        <PageTitle 
          titleId="deposit_funds" 
          back={shouldShowBackButton}
          handleBack={handleBackToCurrencySelector}
          actions={
            <MuiIconButton
              size="small"
              onClick={() => setInfoModalOpen(true)}
            >
              <InfoOutlined />
            </MuiIconButton>
          }
        />
        <PageContent>
          <div className={classes.contentContainer}>
            <div className={classes.bankDetailsCard}>
              {/* Deposit Details Header */}
              <div className={classes.bankDetailsSection}>
                <div className={classes.sectionTitle}>
                  <Text id="deposit_message" />
                </div>

                {shouldShowAccountReference && (
                  <React.Fragment>
                    <div className={classes.bankDetailItem}>
                      <span className={classes.bankDetailLabel}>{t('account_reference')}</span>
                      <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            letterSpacing: '0.6px',
                            cursor: 'pointer',
                            flex: 1,
                            minWidth: 0,
                            wordBreak: 'break-all',
                          }}
                          onClick={() => {
                            navigator.clipboard.writeText(props.account);
                            showToast({ text: 'Account reference copied', variant: 'success' });
                          }}
                          title="Click to copy"
                        >
                          {props.account}
                        </span>
                        <IconButton
                          className={classes.copyButton}
                          size="small"
                          onClick={() => {
                            navigator.clipboard.writeText(props.account);
                            showToast({ text: 'Account reference copied', variant: 'success' });
                          }}
                          title="Copy"
                        >
                          <FileCopyOutlined fontSize="small" />
                        </IconButton>
                      </div>
                    </div>
                    <Text className={classes.referenceHint} id="deposit_info" />
                  </React.Fragment>
                )}
                
                {ownerName && !hideFields.includes('owner_name') && (
                  <div className={classes.bankDetailItem}>
                    <span className={classes.bankDetailLabel}>Account Holder</span>
                    <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span 
                        style={{ cursor: 'pointer', flex: 1 }}
                        onClick={() => {
                          navigator.clipboard.writeText(ownerName);
                          showToast({ text: 'Account holder copied', variant: 'success' });
                        }}
                        title="Click to copy"
                      >
                        {ownerName}
                      </span>
                      <IconButton
                        size="small"
                        onClick={() => {
                          navigator.clipboard.writeText(ownerName);
                          showToast({ text: 'Account holder copied', variant: 'success' });
                        }}
                        className={classes.copyButton}
                        title="Copy"
                      >
                        <FileCopyOutlined fontSize="small" />
                      </IconButton>
                    </div>
                  </div>
                )}
                
                {bankAccount.clabe && !hideFields.includes('clabe') && (
                  <div className={classes.bankDetailItem}>
                    <span className={classes.bankDetailLabel}>CLABE</span>
                    <div className={classes.bankDetailValue}>
                      <SensitiveText
                        hideByDefault={true}
                        showToggle={true}
                        maskMode="dots"
                        showLastDigits={4}
                        style={{
                          fontFamily: 'monospace',
                          fontSize: 14,
                          fontWeight: 600,
                          color: '#333',
                          flex: 1,
                          minWidth: 0,
                          wordBreak: 'break-all',
                          overflow: 'hidden'
                        }}
                        copy={false}
                      >
                        {bankAccount.clabe}
                      </SensitiveText>
                      <IconButton
                        className={classes.copyButton}
                        size="small"
                        onClick={() => {
                          navigator.clipboard.writeText(bankAccount.clabe);
                          showToast({ text: 'CLABE copied', variant: 'success' });
                        }}
                      >
                        <FileCopyOutlined fontSize="small" />
                      </IconButton>
                    </div>
                  </div>
                )}

                {bankAccount.number && !hideFields.includes('account_number') && (
                  <div className={classes.bankDetailItem}>
                    <span className={classes.bankDetailLabel}>Account Number</span>
                    <div className={classes.bankDetailValue}>
                      <SensitiveText
                        hideByDefault={true}
                        showToggle={true}
                        maskMode="dots"
                        showLastDigits={4}
                        style={{
                          fontFamily: 'monospace',
                          fontSize: 14,
                          fontWeight: 600,
                          color: '#333',
                          flex: 1,
                          minWidth: 0,
                          wordBreak: 'break-all',
                          overflow: 'hidden'
                        }}
                        copy={false}
                      >
                        {bankAccount.number}
                      </SensitiveText>
                      <IconButton
                        className={classes.copyButton}
                        size="small"
                        onClick={() => {
                          navigator.clipboard.writeText(bankAccount.number);
                          showToast({ text: 'Account number copied', variant: 'success' });
                        }}
                      >
                        <FileCopyOutlined fontSize="small" />
                      </IconButton>
                    </div>
                  </div>
                )}

                {bankAccount.check_digit && !hideFields.includes('check_digit') && (
                  <div className={classes.bankDetailItem}>
                    <span className={classes.bankDetailLabel}>Check Digit</span>
                    <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          cursor: 'pointer',
                          flex: 1
                        }}
                        onClick={() => {
                          navigator.clipboard.writeText(bankAccount.check_digit);
                          showToast({ text: 'Check digit copied', variant: 'success' });
                        }}
                        title="Click to copy"
                      >
                        {bankAccount.check_digit}
                      </span>
                      <IconButton
                        size="small"
                        onClick={() => {
                          navigator.clipboard.writeText(bankAccount.check_digit);
                          showToast({ text: 'Check digit copied', variant: 'success' });
                        }}
                        className={classes.copyButton}
                        title="Copy"
                      >
                        <FileCopyOutlined fontSize="small" />
                      </IconButton>
                    </div>
                  </div>
                )}

                {bankAccount.iban && !hideFields.includes('iban') && (
                  <div className={classes.bankDetailItem}>
                    <span className={classes.bankDetailLabel}>IBAN</span>
                    <div className={classes.bankDetailValue}>
                      <SensitiveText
                        hideByDefault={true}
                        showToggle={true}
                        maskMode="dots"
                        showLastDigits={5} // Show more to account for the space before last group
                        style={{
                          fontFamily: 'monospace',
                          fontSize: 14,
                          fontWeight: 600,
                          color: '#333',
                          flex: 1,
                          minWidth: 0, // Allow text to shrink
                          wordBreak: 'break-all',
                          overflow: 'hidden'
                        }}
                        copy={false}
                        maskChar="•"
                      >
                        {bankAccount.iban.replace(/(.{4})/g, '$1 ').trim()}
                      </SensitiveText>
                      <IconButton
                        className={classes.copyButton}
                        size="small"
                        onClick={() => {
                          navigator.clipboard.writeText(bankAccount.iban);
                          showToast({ text: 'IBAN copied', variant: 'success' });
                        }}
                      >
                        <FileCopyOutlined fontSize="small" />
                      </IconButton>
                    </div>
                  </div>
                )}
                
                {bankAccount.routing_number && !hideFields.includes('routing_number') && (
                  <div className={classes.bankDetailItem}>
                    <span className={classes.bankDetailLabel}>Routing Number</span>
                    <div className={classes.bankDetailValue}>
                      <SensitiveText
                        hideByDefault={true}
                        showToggle={true}
                        maskMode="dots"
                        showLastDigits={4}
                        style={{ 
                          fontFamily: 'monospace',
                          fontSize: 14,
                          fontWeight: 600,
                          color: '#333',
                          flex: 1,
                          minWidth: 0,
                          wordBreak: 'break-all',
                          overflow: 'hidden'
                        }}
                        copy={false}
                      >
                        {bankAccount.routing_number}
                      </SensitiveText>
                      <IconButton 
                        className={classes.copyButton} 
                        size="small"
                        onClick={() => {
                          navigator.clipboard.writeText(bankAccount.routing_number);
                          showToast({ text: 'Routing number copied', variant: 'success' });
                        }}
                      >
                        <FileCopyOutlined fontSize="small" />
                      </IconButton>
                    </div>
                  </div>
                )}
                
                {/* Bank Information - without section title */}
                {bankAccount.bank_name && !hideFields.includes('bank_name') && (
                <div className={classes.bankDetailItem}>
                  <span className={classes.bankDetailLabel}>Bank Name</span>
                  <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span 
                      style={{ cursor: 'pointer', flex: 1 }}
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.bank_name);
                        showToast({ text: 'Bank name copied', variant: 'success' });
                      }}
                      title="Click to copy"
                    >
                      {bankAccount.bank_name}
                    </span>
                    <IconButton
                      size="small"
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.bank_name);
                        showToast({ text: 'Bank name copied', variant: 'success' });
                      }}
                      className={classes.copyButton}
                      title="Copy"
                    >
                      <FileCopyOutlined fontSize="small" />
                    </IconButton>
                  </div>
                </div>
              )}
              
              {bankAccount.type && !hideFields.includes('account_type') && (
                <div className={classes.bankDetailItem}>
                  <span className={classes.bankDetailLabel}>Account Type</span>
                  <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span 
                      style={{ cursor: 'pointer', flex: 1 }}
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.type);
                        showToast({ text: 'Account type copied', variant: 'success' });
                      }}
                      title="Click to copy"
                    >
                      {bankAccount.type}
                    </span>
                    <IconButton
                      size="small"
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.type);
                        showToast({ text: 'Account type copied', variant: 'success' });
                      }}
                      className={classes.copyButton}
                      title="Copy"
                    >
                      <FileCopyOutlined fontSize="small" />
                    </IconButton>
                  </div>
                </div>
              )}
              
              {bankAccount.swift && !hideFields.includes('swift') && (
                <div className={classes.bankDetailItem}>
                  <span className={classes.bankDetailLabel}>SWIFT Code</span>
                  <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span 
                      style={{ 
                        fontFamily: 'monospace',
                        cursor: 'pointer',
                        flex: 1
                      }}
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.swift);
                        showToast({ text: 'SWIFT code copied', variant: 'success' });
                      }}
                      title="Click to copy"
                    >
                      {bankAccount.swift}
                    </span>
                    <IconButton
                      size="small"
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.swift);
                        showToast({ text: 'SWIFT code copied', variant: 'success' });
                      }}
                      className={classes.copyButton}
                      title="Copy"
                    >
                      <FileCopyOutlined fontSize="small" />
                    </IconButton>
                  </div>
                </div>
              )}
              
              {bankAccount.bic && !hideFields.includes('bic') && (
                <div className={classes.bankDetailItem}>
                  <span className={classes.bankDetailLabel}>BIC</span>
                  <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span 
                      style={{ 
                        fontFamily: 'monospace',
                        cursor: 'pointer',
                        flex: 1
                      }}
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.bic);
                        showToast({ text: 'BIC copied', variant: 'success' });
                      }}
                      title="Click to copy"
                    >
                      {bankAccount.bic}
                    </span>
                    <IconButton
                      size="small"
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.bic);
                        showToast({ text: 'BIC copied', variant: 'success' });
                      }}
                      className={classes.copyButton}
                      title="Copy"
                    >
                      <FileCopyOutlined fontSize="small" />
                    </IconButton>
                  </div>
                </div>
              )}
              
              {/* Addresses - without section title */}
              {bankAccount.branch_address_text && !hideFields.includes('branch_address') && (
                <div className={classes.bankDetailItem}>
                  <span className={classes.bankDetailLabel}>Branch Address</span>
                  <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span 
                      style={{ cursor: 'pointer', flex: 1 }}
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.branch_address_text);
                        showToast({ text: 'Branch address copied', variant: 'success' });
                      }}
                      title="Click to copy"
                    >
                      {bankAccount.branch_address_text}
                    </span>
                    <IconButton
                      size="small"
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccount.branch_address_text);
                        showToast({ text: 'Branch address copied', variant: 'success' });
                      }}
                      className={classes.copyButton}
                      title="Copy"
                    >
                      <FileCopyOutlined fontSize="small" />
                    </IconButton>
                  </div>
                </div>
              )}
              
              {ownerAddress && !hideFields.includes('owner_address') && (
                <div className={classes.bankDetailItem}>
                  <span className={classes.bankDetailLabel}>Account Holder Address</span>
                  <div className={classes.bankDetailValue} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span 
                      style={{ cursor: 'pointer', flex: 1 }}
                      onClick={() => {
                        navigator.clipboard.writeText(ownerAddress);
                        showToast({ text: 'Account holder address copied', variant: 'success' });
                      }}
                      title="Click to copy"
                    >
                      {ownerAddress}
                    </span>
                    <IconButton
                      size="small"
                      onClick={() => {
                        navigator.clipboard.writeText(ownerAddress);
                        showToast({ text: 'Account holder address copied', variant: 'success' });
                      }}
                      className={classes.copyButton}
                      title="Copy"
                    >
                      <FileCopyOutlined fontSize="small" />
                    </IconButton>
                  </div>
                </div>
              )}
              </div>
            </div>

            <FeeDisplay />
            <ExchangeRateDisplay />
          </div>
        </PageContent>
        <InfoModal />
      </React.Fragment>
    );
  }

  // Show international payment selection if needed
  if (showInternationalPaymentSelector && selectedSourceCurrency && !showBankAccountFlow) {
    return (
      <React.Fragment>
        <PageTitle
          titleId="deposit_funds"
          back={shouldShowBackButton}
          handleBack={handleBackToCurrencySelector}
        />
        <PageContent>
          <div className={classes.contentContainer}>
            <View pv={2}>
              <div className={classes.currencySelectionContainer}>
                <Text
                  variant="h6"
                  align="center"
                  style={{
                    marginBottom: 8,
                    fontWeight: 500,
                    color: '#333'
                  }}
                >
                  Is this an international payment?
                </Text>

                <Text
                  variant="body2"
                  align="center"
                  color="textSecondary"
                  style={{
                    marginBottom: 32,
                    lineHeight: 1.5,
                    maxWidth: 450
                  }}
                >
                  Select the type of payment you'll be making to get the correct bank account details
                </Text>

                <TextField
                  className={classes.sourceSelector}
                  select
                  label="Payment Type"
                  value={isInternationalPayment === null ? '' : (isInternationalPayment ? 'international' : 'local')}
                  onChange={(e) => {
                    const value = e.target.value;
                    setIsInternationalPayment(value === 'international');
                  }}
                  variant="outlined"
                  margin="dense"
                >
                  <MenuItem value="local">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 0' }}>
                      <Text style={{ fontWeight: 600, fontSize: 15 }}>
                        Local Payment
                      </Text>
                      <Text style={{ fontSize: 13, color: '#666' }}>
                        {selectedSourceCurrency === 'USD' && 'ACH or domestic wire transfers'}
                        {selectedSourceCurrency === 'EUR' && 'SEPA transfers within Europe'}
                        {selectedSourceCurrency === 'MXN' && 'SPEI transfers within Mexico'}
                        {!['USD', 'EUR', 'MXN'].includes(selectedSourceCurrency) && 'Local bank transfers'}
                      </Text>
                    </div>
                  </MenuItem>
                  <MenuItem value="international">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 0' }}>
                      <Text style={{ fontWeight: 600, fontSize: 15 }}>
                        International Payment
                      </Text>
                      <Text style={{ fontSize: 13, color: '#666' }}>
                        SWIFT payments
                      </Text>
                    </div>
                  </MenuItem>
                </TextField>
              </div>
            </View>
          </div>
        </PageContent>
      </React.Fragment>
    );
  }

  // Show currency selection first if multiple zones are supported
  if (showCurrencySelector && !showBankAccountFlow) {
    return (
      <React.Fragment>
        <PageTitle titleId="deposit_funds" />
        <PageContent>
        <div className={classes.contentContainer}>
          <div className={classes.contentContainer}>
          <View pv={2}>
            <div className={classes.currencySelectionContainer}>
              <Text
                variant="h6"
                align="center"
                style={{
                  marginBottom: 8,
                  fontWeight: 500,
                  color: '#333'
                }}
              >
                Select currency to view your local bank details
              </Text>

              <Text
                variant="body2"
                align="center"
                color="textSecondary"
                style={{
                  marginBottom: 32,
                  lineHeight: 1.5,
                  maxWidth: 400
                }}
              >
                Choose your preferred deposit currency to get personalized banking information
              </Text>

              <TextField
                className={classes.sourceSelector}
                select
                label={t('bridge_deposit_source_currency_label')}
                value={selectedSourceCurrency}
                onChange={(e) => setSelectedSourceCurrency(e.target.value)}
                variant="outlined"
                margin="dense"
              >
                {availableSourceCurrencies.map((currency) => {
                  const countryCode = getCurrencyCountryCode(currency);
                  return (
                    <MenuItem key={currency} value={currency}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {countryCode && (
                          <Flag
                            code={countryCode}
                            height="16"
                            width="20"
                            style={{
                              borderRadius: 2,
                              objectFit: 'cover'
                            }}
                          />
                        )}
                        <Text style={{ fontWeight: 500 }}>
                          {currency.toUpperCase()}
                        </Text>
                      </div>
                    </MenuItem>
                  );
                })}
              </TextField>
            </div>
          </View>
          </div>
          </div>
      </PageContent>
      </React.Fragment>
    );
  }

  // Show account creation flow
  return (
    <React.Fragment>
      <PageTitle 
        titleId="deposit_funds" 
        back={shouldShowBackButton}
        handleBack={handleBackToCurrencySelector}
        actions={
          <MuiIconButton
            size="small"
            onClick={() => setInfoModalOpen(true)}
          >
            <InfoOutlined />
          </MuiIconButton>
        }
      />
      <PageContent>
        <div className={classes.contentContainer}>
          {creationError ? (
            <View pv={1}>
              <Text align="center" variant="body1" color="textSecondary">
                We were unable to generate your deposit account details. Please try again or contact support if the problem persists.
              </Text>
            </View>
          ) : null}

          {isGenerating && (
            <div style={{ textAlign: 'center', padding: '40px 24px' }}>
              <div style={{ marginBottom: 24 }}>
                <CircularProgress size={40} style={{ color: classes.primaryColor || '#1976d2' }} />
              </div>
              <div className={classes.sectionTitle} style={{ marginBottom: 8, textAlign: 'center' }}>
                <Text id="bridge_deposit_creating_account" />
              </div>
              <Text style={{ color: '#757575', fontSize: 14, lineHeight: 1.5 }}>
                This usually takes a few moments...
              </Text>
            </div>
          )}
        </div>
      </PageContent>
      
      {!isGenerating && creationError && (
        <PageButtons
          layout={'material'}
          items={[
            {
              id: 'bridge_deposit_retry',
              capitalize: true,
              type: 'submit',
              variant: 'contained',
              onPress: handleRetryCreation,
            }
          ]}
        />
      )}

      <InfoModal />
    </React.Fragment>
  );
}
