import React, { Component, useMemo, useState } from 'react';
import * as yup from 'yup';
import { get } from 'lodash';
import Big from 'big.js';
import { Formik } from 'formik';
import { Box, Grid } from '@material-ui/core';
import { withStyles } from '@material-ui/core/styles';
import AccountSelector from '../selectors/AccountSelector';
import AccountSelectingCard from '../selectors/AccountSelectingCard';
import { createDebit, createTransfer, deleteItem } from '@nuage/shared/utils/rehive';
import { getCurrencyCode, getSmartBankAccountDisplay } from '@nuage/shared/utils/general';
import { isV2Config, getAvailableBankCurrenciesForCountry, getBankCurrency, getAvailableSourceCurrencies, getZoneFeeSubtypes, getAvailableZonesForCountry, shouldShowZoneSelector, getZoneDisplayInfo, requiresManualWithdrawal, isManualProcessingZone, getManualProcessingPaddingBps, getManualProcessingSubtypes, isManualProcessingSubtype } from 'util/bankConfig';
import { getName as getCountryName } from 'country-list';
import Text from 'components/outputs/Text';
import PageTitle from 'components/layout/page/PageTitle';
import PageContent from 'components/layout/page/PageContent';
import PageButtons from 'components/layout/page/PageButtons';
import ConfirmPage from 'components/layout/page/ConfirmPageNew';
import SuccessPage from 'components/layout/page/SuccessPageNew';
import FailedPage from 'components/layout/page/FailedPageNew';
import { checkIfStellar } from 'util/crypto';
import { calculateRate, formatAmountString } from 'util/rates';
import ErrorOutput from 'components/outputs/Error';
import {
  useFee as _useFee,
  useLimitValidation as _useLimitValidation,
  useFeeWithConversion as _useFeeWithConversion,
  getFees,
} from 'util/fees';
import { useWithdrawSubtypeConfig } from '@nuage/shared/hooks/useAppConfig';
import { useUserExchangeRates } from '@nuage/shared/hooks/bridgeAPI';
import { useQuery } from 'react-query';
import { getCompanyCurrencies } from 'util/rehive';
import Info from 'components/outputs/Info';
import AmountInput from '../AmountInput';
import moment from 'moment';
import CurrencyBadge from '../currency/CurrencyBadge';
import { View } from 'components/layout/View';
import Icon from 'components/outputs/NewIcon';
import CardWithLabel from 'components/outputs/CardWithLabel';
import CardContent from 'components/outputs/CardContent';
import WalletCardContent from '../currency/WalletCardContent';
import Help from '@material-ui/icons/Help';
import { useTheme } from 'components/app/context';
import HelpCenterPage from 'screens/help_center';
import AddWithdrawAccount from './withdraw/AddWithdrawAccount';
import { Button } from 'components/inputs/Button';
import { CircularProgress, TextField, MenuItem } from '@material-ui/core';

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

/**
 * Determine the withdraw subtype based on bank config and selected account
 * @param {Object} bankConfig - The bank configuration object
 * @param {Object} selectedAccount - The selected bank account
 * @param {Object} withdrawSubtypeConfig - Fallback subtype config from actions
 * @param {boolean} isCrypto - Whether this is a crypto withdrawal
 * @param {boolean} isBankWithdraw - Whether this is a bank withdrawal for crypto
 * @param {string} selectedZone - The selected zone (ACH, WIRE, etc.)
 * @returns {string} The withdraw subtype to use
 */
function getWithdrawSubtype(bankConfig, selectedAccount, withdrawSubtypeConfig, isCrypto, isBankWithdraw, selectedZone) {
  // If a zone is selected, use its subtype
  if (selectedZone) {
    // Check if this zone uses manual processing
    if (isManualProcessingZone(bankConfig, selectedZone)) {
      const { debitSubtype } = getManualProcessingSubtypes(bankConfig);
      console.log('🔍 Selected zone is manual processing, using debitSubtype:', debitSubtype);
      return debitSubtype;
    }

    // Otherwise get the zone's display info
    const zoneInfo = getZoneDisplayInfo(selectedZone, bankConfig);
    if (zoneInfo && zoneInfo.subtype) {
      return zoneInfo.subtype;
    }
  }

  // For V2 bank config, try to determine subtype from zoneSubtypes first
  if (isV2Config(bankConfig) && selectedAccount) {
    try {
      const country = selectedAccount.branch_address?.country;
      const bankCurrency = selectedAccount.bank_currency;
      
      if (country && bankCurrency) {
        // Get all zones for this country
        const countryZones = [];
        if (bankConfig.bankingZones) {
          for (const [zone, countries] of Object.entries(bankConfig.bankingZones)) {
            if (countries.includes(country) || countries.includes("*")) {
              countryZones.push(zone);
            }
          }
        }
        
        // Find the zone that supports this bank currency
        let selectedZone = null;
        for (const zone of countryZones) {
          const zoneCurrencies = bankConfig.zoneDefaultCurrencies?.[zone];
          if (zoneCurrencies === null || // Zone accepts any currency
              (zoneCurrencies && zoneCurrencies.includes(bankCurrency))) {
            selectedZone = zone;
            break;
          }
        }
        
        // Get the subtype for this zone from zoneSubtypes
        if (selectedZone) {
          // Check if this zone uses manual processing
          if (isManualProcessingZone(bankConfig, selectedZone)) {
            const { debitSubtype } = getManualProcessingSubtypes(bankConfig);
            console.log('🔍 Zone is manual processing, using debitSubtype:', debitSubtype);
            return debitSubtype;
          }

          // Otherwise use the zone's configured subtype
          if (bankConfig.zoneSubtypes?.withdraw?.[selectedZone]) {
            const zoneSubtypes = bankConfig.zoneSubtypes.withdraw[selectedZone];
            if (zoneSubtypes && zoneSubtypes.length > 0) {
              return zoneSubtypes[0]; // Use the first subtype for the zone
            }
          }
        }
      }
    } catch (error) {
      console.warn('Error determining withdraw subtype from bank config:', error);
    }
  }
  
  // For crypto withdrawals that are not bank withdrawals, use withdraw_crypto
  if (isCrypto && !isBankWithdraw) {
    return 'withdraw_crypto';
  }
  
  // Fallback to configured subtype or withdraw_manual
  return withdrawSubtypeConfig?.defaultSubtype || 'withdraw_manual';
}

// Exchange Rate Display Component for main form (functional component to use hooks)
function ExchangeRateDisplay({ 
  selectedAccount, 
  currency, 
  companyCurrencies, 
  companyCurrenciesLoading,
  classes,
  amount,
  bankConfig,
  selectedZone,
  conversionRates
}) {
  // Get target currency for exchange rate API (bank destination currency)
  const targetCurrencyForRate = React.useMemo(() => {
    if (!selectedAccount?.bank_currency) {
      return null;
    }
    return selectedAccount.bank_currency.toLowerCase();
  }, [selectedAccount?.bank_currency]);

  // Get source currency for exchange rate API (account currency mapped to base currency)
  const sourceCurrencyForRate = React.useMemo(() => {
    if (!currency?.currency) {
      return null;
    }
    
    // If company currencies are still loading, wait for them
    if (companyCurrenciesLoading) {
      return null;
    }
    
    // If we have company currencies, use the metadata approach
    if (companyCurrencies?.results) {
      const baseCurrency = getBaseCurrencyForExchangeRate(currency.currency, companyCurrencies);
      return baseCurrency?.toLowerCase();
    }
    
    // Fallback: If company currencies are not available, use pattern-based mapping
    const currencyCode = currency.currency.code?.toUpperCase();
    let fallbackCurrency = currencyCode;
    
    // Apply the same fallback logic as in getBaseCurrencyForExchangeRate
    if (currencyCode?.includes('USDC') || currencyCode?.includes('USDT') || currencyCode?.includes('DAI')) {
      fallbackCurrency = 'USD';
    } else if (currencyCode?.includes('EURC') || currencyCode?.includes('EURS')) {
      fallbackCurrency = 'EUR';
    }
    
    return fallbackCurrency?.toLowerCase();
  }, [currency?.currency, companyCurrencies, companyCurrenciesLoading]);

  // Determine if this is a cross-currency withdrawal requiring exchange rates
  const isCrossCurrencyWithdraw = React.useMemo(() => {
    // Early exit conditions to prevent unnecessary rate fetching
    if (!sourceCurrencyForRate || !targetCurrencyForRate) {
      return false;
    }
    
    // Additional safety check: if source and target are already the same, no conversion needed
    if (sourceCurrencyForRate === targetCurrencyForRate) {
      return false;
    }
    
    // Extra validation: ensure we have valid currency data before determining cross-currency status
    if (!currency?.currency?.code || !selectedAccount?.bank_currency) {
      return false;
    }
    
    // Compare base currencies: USDC withdrawal to EUR bank (USD != EUR) = cross-currency
    return sourceCurrencyForRate !== targetCurrencyForRate;
  }, [sourceCurrencyForRate, targetCurrencyForRate, currency?.currency?.code, selectedAccount?.bank_currency]);

  // Get exchange rates for cross-currency withdrawals (e.g., USDC -> EUR for EUR bank account)
  const exchangeRatesEnabled = isCrossCurrencyWithdraw && 
    Boolean(sourceCurrencyForRate && targetCurrencyForRate) && 
    sourceCurrencyForRate !== targetCurrencyForRate;
    
  const { data: exchangeRates, isLoading: exchangeRatesLoading } = useUserExchangeRates(
    sourceCurrencyForRate,
    targetCurrencyForRate,
    exchangeRatesEnabled // Only enabled for cross-currency withdrawals with valid currency codes AND different currencies
  );

  // Get conversion rate map early so we can use it for bank currency rate check
  const conversionRateMap = conversionRates?.rates;

  // Fetch missing bank currency rate from conversion extension if not in company rates
  const needsBankCurrencyRate = React.useMemo(() => {
    if (!isCrossCurrencyWithdraw || !targetCurrencyForRate || !sourceCurrencyForRate) {
      return false;
    }

    // Check if target currency exists in company rates
    const targetCurrencyKey = targetCurrencyForRate.toUpperCase();
    const hasCurrencyInCompanyRates = conversionRateMap &&
      Object.keys(conversionRateMap).some(key =>
        key.includes(`:${targetCurrencyKey}`) || key.includes(`${targetCurrencyKey}:`)
      );

    // Need to fetch if not in company rates
    return !hasCurrencyInCompanyRates;
  }, [isCrossCurrencyWithdraw, targetCurrencyForRate, sourceCurrencyForRate, conversionRateMap]);

  const { data: bankCurrencyRate, isLoading: bankCurrencyRateLoading } = useQuery(
    ['bankCurrencyConversionRate', sourceCurrencyForRate, targetCurrencyForRate, currency?.currency?.code],
    async () => {
      const { getConversionRates } = await import('util/rehive');

      // Use the actual wallet currency code (e.g., USDC_SOL) not the base currency (USD)
      const walletCurrencyCode = currency?.currency?.code?.toUpperCase();

      // Fetch both USD pairs to calculate the cross rate
      const sourceKey = `USD:${walletCurrencyCode}`;
      const targetKey = `USD:${targetCurrencyForRate?.toUpperCase()}`;
      const keys = `${sourceKey},${targetKey}`;

      const response = await getConversionRates(keys);

      // Extract rates from response structure: { data: { rates: { "USD:XXX": {...}, "USD:YYY": {...} } } }
      const ratesMap = response?.data?.rates || {};

      if (!ratesMap || Object.keys(ratesMap).length === 0) {
        throw new Error('No rates found for currency pairs');
      }

      // Merge with company rates to ensure we have USD:USDC_SOL if it exists there
      const mergedRates = { ...conversionRateMap, ...ratesMap };

      // Use calculateRate to compute the cross rate through USD
      // Use wallet currency code (USDC_SOL) not the base currency (USD)
      const rate = calculateRate(
        walletCurrencyCode,
        targetCurrencyForRate?.toUpperCase(),
        mergedRates
      );

      if (!rate || rate === 0) {
        throw new Error('Failed to calculate cross rate');
      }

      return rate.toString();
    },
    {
      enabled: needsBankCurrencyRate,
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 30 * 60 * 1000, // 30 minutes
      retry: 2,
    }
  );

  const manualProcessingMeta = React.useMemo(() => {
    if (!bankConfig || !selectedAccount) {
      return { isManual: false, zone: null, paddingBps: null };
    }

    const isManual = requiresManualWithdrawal(bankConfig, selectedAccount, selectedZone);
    if (!isManual) {
      return { isManual: false, zone: null, paddingBps: null };
    }

    let resolvedZone = selectedZone || null;

    if (!resolvedZone) {
      const country = selectedAccount.branch_address?.country || selectedAccount.country;
      const bankCurrency = selectedAccount.bank_currency || selectedAccount.currency;
      const availableZones = getAvailableZonesForCountry(
        bankConfig,
        country,
        bankCurrency
      ) || [];

      resolvedZone = availableZones.find(zone => isManualProcessingZone(bankConfig, zone))
        || availableZones[0]
        || null;
    }

    const paddingBps = getManualProcessingPaddingBps(bankConfig, resolvedZone);

    return {
      isManual: true,
      zone: resolvedZone,
      paddingBps,
    };
  }, [bankConfig, selectedAccount, selectedZone]);

  // Helper function to format exchange rate (shared between components)
  // Always show rate >= 1 by flipping currencies if needed
  const formatExchangeRate = (rate) => {
    if (!rate) return 'Rate unavailable';
    
    const rateValue = new Big(rate);
    const displaySourceCurrency = currency?.currency?.display_code || currency?.currency?.code;
    const displayTargetCurrency = selectedAccount?.bank_currency?.toUpperCase();
    
    // If rate is less than 1, flip it to show the inverse
    if (rateValue.lt(1)) {
      const inverseRate = new Big(1).div(rateValue);
      const formattedRate = inverseRate.toFixed(Math.min(6, Math.max(2, inverseRate.toString().split('.')[1]?.length || 2)));
      return `1 ${displayTargetCurrency} = ${formattedRate} ${displaySourceCurrency?.toUpperCase()}`;
    } else {
      const formattedRate = rateValue.toFixed(Math.min(6, Math.max(2, rateValue.toString().split('.')[1]?.length || 2)));
      return `1 ${displaySourceCurrency?.toUpperCase()} = ${formattedRate} ${displayTargetCurrency}`;
    }
  };

  // Calculate the converted amount
  const conversionRateLoading = conversionRates?.loading;

  const fallbackCompanyRate = React.useMemo(() => {
    if (!manualProcessingMeta.isManual) {
      return null;
    }

    const rateSource = conversionRateMap;
    if (!rateSource) {
      return null;
    }

    if (!sourceCurrencyForRate || !targetCurrencyForRate) {
      return null;
    }

    try {
      const fromCode = sourceCurrencyForRate.toUpperCase();
      const toCode = targetCurrencyForRate.toUpperCase();
      const rate = calculateRate(fromCode, toCode, rateSource);

      if (!rate || Number.isNaN(rate) || !Number.isFinite(rate) || rate <= 0) {
        return null;
      }

      return new Big(rate).toString();
    } catch (error) {
      console.warn('Failed to calculate manual withdrawal fallback rate', error);
      return null;
    }
  }, [
    manualProcessingMeta.isManual,
    conversionRateMap,
    sourceCurrencyForRate,
    targetCurrencyForRate
  ]);

  const baseSellRate = exchangeRates?.data?.sell_rate || bankCurrencyRate || fallbackCompanyRate;

  const effectiveSellRate = React.useMemo(() => {
    const baseRate = baseSellRate;
    if (!baseRate) {
      return baseRate;
    }

    const paddingBps = manualProcessingMeta.paddingBps;
    if (paddingBps === null || paddingBps === undefined) {
      return baseRate;
    }

    try {
      // For withdrawals, subtract padding to give user a worse rate (less target currency)
      // e.g., if rate is 18.5 ZAR per USDC and padding is 75 bps (0.75%)
      // multiplier = 1 - 0.0075 = 0.9925
      // effective rate = 18.5 * 0.9925 = 18.36125 (user gets less ZAR)
      const multiplier = new Big(1).minus(new Big(paddingBps).div(10000));
      return new Big(baseRate).times(multiplier).toString();
    } catch (error) {
      console.warn('Failed to apply manual withdrawal exchange rate padding', error);
      return baseRate;
    }
  }, [baseSellRate, manualProcessingMeta.paddingBps]);

  const convertedAmount = React.useMemo(() => {
    if (!amount || !effectiveSellRate) return null;
    try {
      const rate = new Big(effectiveSellRate);
      const sourceAmount = new Big(amount);
      return sourceAmount.times(rate).toFixed(2);
    } catch (e) {
      return null;
    }
  }, [amount, effectiveSellRate]);

  // Helper function to format the amount with currency
  const formatCurrencyAmount = (amount, currencyCode) => {
    if (!amount) return '';
    // Format with commas for thousands
    const formatted = parseFloat(amount).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${formatted} ${currencyCode?.toUpperCase()}`;
  };

  if (!isCrossCurrencyWithdraw) return null;

  // Main form display with live quote
  return (
    <div className={classes.exchangeRateWrapper}>
      <Text 
        style={{ 
          fontSize: 12,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          color: '#777',
          marginBottom: 16,
        }}
      >
        {amount ? 'Estimated Conversion' : 'Exchange Rate'}
      </Text>
      
      {/* Show conversion quote if amount is entered */}
      {amount && convertedAmount ? (
        <>
          <div className={classes.exchangeRateItem} style={{ 
            backgroundColor: classes.exchangeQuoteBackground || 'rgba(25, 118, 210, 0.04)',
            padding: '12px 16px',
            borderRadius: 8,
            marginBottom: 12
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
              <span style={{ fontSize: 12, color: '#666' }}>
                You withdraw
              </span>
              <span style={{ fontSize: 16, fontWeight: 600, color: '#333' }}>
                {formatCurrencyAmount(amount, currency?.currency?.display_code || currency?.currency?.code)}
              </span>
            </div>
            <div style={{ 
              display: 'flex', 
              alignItems: 'center',
              fontSize: 20,
              color: '#999'
            }}>
              →
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, alignItems: 'flex-end' }}>
              <span style={{ fontSize: 12, color: '#666' }}>
                Bank receives
              </span>
              <span style={{ fontSize: 16, fontWeight: 600, color: classes.primaryColor || '#1976d2' }}>
                ≈ {formatCurrencyAmount(convertedAmount, selectedAccount?.bank_currency)}
              </span>
            </div>
          </div>
          <div className={classes.exchangeRateItem} style={{ paddingTop: 8, paddingBottom: 8 }}>
            <span className={classes.exchangeRateLabel} style={{ fontSize: 12 }}>Rate</span>
            <span className={classes.exchangeRateValue} style={{ fontSize: 12 }}>
              {(!effectiveSellRate && (exchangeRatesLoading || conversionRateLoading)) ? (
                <CircularProgress size={14} />
              ) : (
                formatExchangeRate(effectiveSellRate)
              )}
            </span>
          </div>
        </>
      ) : (
        // Just show the rate when no amount is entered
        <div className={classes.exchangeRateItem}>
          <span className={classes.exchangeRateLabel}>Current Rate</span>
          <span className={classes.exchangeRateValue}>
            {(!effectiveSellRate && (exchangeRatesLoading || conversionRateLoading)) ? (
              <CircularProgress size={16} />
            ) : (
              formatExchangeRate(effectiveSellRate)
            )}
          </span>
        </div>
      )}
      
      {/* Simplified disclaimer for main form */}
      {!amount && (
        <div style={{ marginTop: 12 }}>
          <Text style={{ 
            fontSize: 11, 
            color: '#999', 
            lineHeight: 1.3,
          }}>
            Enter an amount to see estimated conversion
          </Text>
        </div>
      )}
    </div>
  );
}

// Exchange Rate Container for Confirm Page (functional component to use hooks)
function ConfirmExchangeRateContainer({ 
  selectedAccount, 
  currency, 
  companyCurrencies, 
  companyCurrenciesLoading,
  amount,
  classes,
  bankConfig,
  selectedZone,
  conversionRates
}) {
  // Get target currency for exchange rate API (bank destination currency)
  const targetCurrencyForRate = React.useMemo(() => {
    if (!selectedAccount?.bank_currency) {
      return null;
    }
    return selectedAccount.bank_currency.toLowerCase();
  }, [selectedAccount?.bank_currency]);

  // Get source currency for exchange rate API (account currency mapped to base currency)
  const sourceCurrencyForRate = React.useMemo(() => {
    if (!currency?.currency) {
      return null;
    }
    
    // If company currencies are still loading, wait for them
    if (companyCurrenciesLoading) {
      return null;
    }
    
    // If we have company currencies, use the metadata approach
    if (companyCurrencies?.results) {
      const baseCurrency = getBaseCurrencyForExchangeRate(currency.currency, companyCurrencies);
      return baseCurrency?.toLowerCase();
    }
    
    // Fallback: If company currencies are not available, use pattern-based mapping
    const currencyCode = currency.currency.code?.toUpperCase();
    let fallbackCurrency = currencyCode;
    
    // Apply the same fallback logic as in getBaseCurrencyForExchangeRate
    if (currencyCode?.includes('USDC') || currencyCode?.includes('USDT') || currencyCode?.includes('DAI')) {
      fallbackCurrency = 'USD';
    } else if (currencyCode?.includes('EURC') || currencyCode?.includes('EURS')) {
      fallbackCurrency = 'EUR';
    }
    
    return fallbackCurrency?.toLowerCase();
  }, [currency?.currency, companyCurrencies, companyCurrenciesLoading]);

  // Determine if this is a cross-currency withdrawal requiring exchange rates
  const isCrossCurrencyWithdraw = React.useMemo(() => {
    // Early exit conditions to prevent unnecessary rate fetching
    if (!sourceCurrencyForRate || !targetCurrencyForRate) {
      return false;
    }
    
    // Additional safety check: if source and target are already the same, no conversion needed
    if (sourceCurrencyForRate === targetCurrencyForRate) {
      return false;
    }
    
    // Extra validation: ensure we have valid currency data before determining cross-currency status
    if (!currency?.currency?.code || !selectedAccount?.bank_currency) {
      return false;
    }
    
    // Compare base currencies: USDC withdrawal to EUR bank (USD != EUR) = cross-currency
    return sourceCurrencyForRate !== targetCurrencyForRate;
  }, [sourceCurrencyForRate, targetCurrencyForRate, currency?.currency?.code, selectedAccount?.bank_currency]);

  // Get exchange rates for cross-currency withdrawals
  const exchangeRatesEnabled = isCrossCurrencyWithdraw && 
    Boolean(sourceCurrencyForRate && targetCurrencyForRate) && 
    sourceCurrencyForRate !== targetCurrencyForRate;
    
  const { data: exchangeRates, isLoading: exchangeRatesLoading } = useUserExchangeRates(
    sourceCurrencyForRate,
    targetCurrencyForRate,
    exchangeRatesEnabled
  );

  // Get conversion rate map early
  const conversionRateMap = conversionRates?.rates;

  // Check if we need to fetch bank currency rate from conversion service
  const needsBankCurrencyRate = React.useMemo(() => {
    if (!isCrossCurrencyWithdraw || !targetCurrencyForRate || !sourceCurrencyForRate) {
      return false;
    }

    // Check if target currency exists in company rates
    const targetCurrencyKey = targetCurrencyForRate.toUpperCase();
    const hasCurrencyInCompanyRates = conversionRateMap &&
      Object.keys(conversionRateMap).some(key =>
        key.includes(`:${targetCurrencyKey}`) || key.includes(`${targetCurrencyKey}:`)
      );

    return !hasCurrencyInCompanyRates;
  }, [isCrossCurrencyWithdraw, targetCurrencyForRate, sourceCurrencyForRate, conversionRateMap]);

  const { data: bankCurrencyRate, isLoading: bankCurrencyRateLoading } = useQuery(
    ['bankCurrencyConversionRate', sourceCurrencyForRate, targetCurrencyForRate, currency?.currency?.code],
    async () => {
      const { getConversionRates } = await import('util/rehive');

      const walletCurrencyCode = currency?.currency?.code?.toUpperCase();
      const sourceKey = `USD:${walletCurrencyCode}`;
      const targetKey = `USD:${targetCurrencyForRate?.toUpperCase()}`;
      const keys = `${sourceKey},${targetKey}`;

      const response = await getConversionRates(keys);
      const ratesMap = response?.data?.rates || {};

      if (!ratesMap || Object.keys(ratesMap).length === 0) {
        throw new Error('No rates found for currency pairs');
      }

      const mergedRates = { ...conversionRateMap, ...ratesMap };
      const rate = calculateRate(
        walletCurrencyCode,
        targetCurrencyForRate?.toUpperCase(),
        mergedRates
      );

      if (!rate || rate === 0) {
        throw new Error('Failed to calculate cross rate');
      }

      return rate.toString();
    },
    {
      enabled: needsBankCurrencyRate,
      staleTime: 5 * 60 * 1000,
      cacheTime: 30 * 60 * 1000,
      retry: 2,
    }
  );

  const manualProcessingMeta = React.useMemo(() => {
    if (!bankConfig || !selectedAccount) {
      return { isManual: false, zone: null, paddingBps: null };
    }

    const isManual = requiresManualWithdrawal(bankConfig, selectedAccount, selectedZone);
    if (!isManual) {
      return { isManual: false, zone: null, paddingBps: null };
    }

    let resolvedZone = selectedZone || null;

    if (!resolvedZone) {
      const country = selectedAccount.branch_address?.country || selectedAccount.country;
      const bankCurrency = selectedAccount.bank_currency || selectedAccount.currency;
      const availableZones = getAvailableZonesForCountry(
        bankConfig,
        country,
        bankCurrency
      ) || [];

      resolvedZone = availableZones.find(zone => isManualProcessingZone(bankConfig, zone))
        || availableZones[0]
        || null;
    }

    const paddingBps = getManualProcessingPaddingBps(bankConfig, resolvedZone);

    return {
      isManual: true,
      zone: resolvedZone,
      paddingBps,
    };
  }, [bankConfig, selectedAccount, selectedZone]);

  const conversionRateLoading = conversionRates?.loading;

  const fallbackCompanyRate = React.useMemo(() => {
    if (!manualProcessingMeta.isManual) {
      return null;
    }

    const rateSource = conversionRateMap;
    if (!rateSource) {
      return null;
    }

    if (!sourceCurrencyForRate || !targetCurrencyForRate) {
      return null;
    }

    try {
      const fromCode = sourceCurrencyForRate.toUpperCase();
      const toCode = targetCurrencyForRate.toUpperCase();
      const rate = calculateRate(fromCode, toCode, rateSource);

      if (!rate || Number.isNaN(rate) || !Number.isFinite(rate) || rate <= 0) {
        return null;
      }

      return new Big(rate).toString();
    } catch (error) {
      console.warn('Failed to calculate confirm manual withdrawal fallback rate', error);
      return null;
    }
  }, [
    manualProcessingMeta.isManual,
    conversionRateMap,
    sourceCurrencyForRate,
    targetCurrencyForRate
  ]);

  const baseSellRate = exchangeRates?.data?.sell_rate || bankCurrencyRate || fallbackCompanyRate;

  // Helper function to format exchange rate
  const formatExchangeRate = (rate) => {
    if (!rate) return 'Rate unavailable';
    
    const rateValue = new Big(rate);
    const displaySourceCurrency = currency?.currency?.display_code || currency?.currency?.code;
    const displayTargetCurrency = selectedAccount?.bank_currency?.toUpperCase();
    
    // If rate is less than 1, flip it to show the inverse
    if (rateValue.lt(1)) {
      const inverseRate = new Big(1).div(rateValue);
      const formattedRate = inverseRate.toFixed(Math.min(6, Math.max(2, inverseRate.toString().split('.')[1]?.length || 2)));
      return `1 ${displayTargetCurrency} = ${formattedRate} ${displaySourceCurrency?.toUpperCase()}`;
    } else {
      const formattedRate = rateValue.toFixed(Math.min(6, Math.max(2, rateValue.toString().split('.')[1]?.length || 2)));
      return `1 ${displaySourceCurrency?.toUpperCase()} = ${formattedRate} ${displayTargetCurrency}`;
    }
  };

  // Calculate the converted amount
  const effectiveSellRate = React.useMemo(() => {
    const baseRate = baseSellRate;
    if (!baseRate) {
      return baseRate;
    }

    const paddingBps = manualProcessingMeta.paddingBps;
    if (paddingBps === null || paddingBps === undefined) {
      return baseRate;
    }

    try {
      // For withdrawals, subtract padding to give user a worse rate (less target currency)
      const multiplier = new Big(1).minus(new Big(paddingBps).div(10000));
      return new Big(baseRate).times(multiplier).toString();
    } catch (error) {
      console.warn('Failed to apply confirm manual withdrawal exchange rate padding', error);
      return baseRate;
    }
  }, [baseSellRate, manualProcessingMeta.paddingBps]);

  const convertedAmount = React.useMemo(() => {
    if (!amount || !effectiveSellRate) return null;
    try {
      const rate = new Big(effectiveSellRate);
      const sourceAmount = new Big(amount);
      return sourceAmount.times(rate).toFixed(2);
    } catch (e) {
      return null;
    }
  }, [amount, effectiveSellRate]);

  // Helper function to format the amount with currency
  const formatCurrencyAmount = (amount, currencyCode) => {
    if (!amount) return '';
    // Format with commas for thousands
    const formatted = parseFloat(amount).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${formatted} ${currencyCode?.toUpperCase()}`;
  };

  if (!isCrossCurrencyWithdraw) return null;

  return (
    <div className={classes.confirmExchangeWrapper}>
      <Text
        variant="h6"
        style={{ marginBottom: 0 }}
      >
        Exchange Rate
      </Text>
      
      {/* Conversion info */}
      <div className={classes.confirmExchangeItemWrapper}>
        <Text variant="body2" style={{ fontSize: 12 }}>
          Conversion
        </Text>
        <div className={classes.confirmExchangeValueWrapper}>
          <Text
            variant="body2"
            color="primary"
            className={classes.confirmExchangeValue}
          >
            Your {currency?.currency?.display_code || currency?.currency?.code} will be converted to {selectedAccount?.bank_currency?.toUpperCase()}
          </Text>
        </div>
      </div>
      
      {/* Exchange rate */}
      <div className={classes.confirmExchangeItemWrapper}>
        <Text variant="body2" style={{ fontSize: 12 }}>
          Indicative Rate
        </Text>
        <div className={classes.confirmExchangeValueWrapper}>
          <Text
            variant="body2"
            color="primary"
            className={classes.confirmExchangeValue}
          >
            {(!effectiveSellRate && (exchangeRatesLoading || conversionRateLoading)) ? (
              <CircularProgress size={16} />
            ) : (
              formatExchangeRate(effectiveSellRate)
            )}
          </Text>
        </div>
      </div>
      
      {/* Converted amount */}
      {amount && convertedAmount && (
        <div className={classes.confirmExchangeItemWrapper}>
          <Text variant="body2" style={{ fontSize: 12 }}>
            You receive
          </Text>
          <div className={classes.confirmExchangeValueWrapper}>
            <Text
              variant="body2"
              color="primary"
              className={classes.confirmExchangeValue}
              style={{ color: classes.primaryColor || '#1976d2', fontWeight: 600 }}
            >
              ≈ {formatCurrencyAmount(convertedAmount, selectedAccount?.bank_currency)}
            </Text>
          </div>
        </div>
      )}
      
      {/* Disclaimer */}
      <Text style={{ 
        marginTop: 16,
        fontSize: 11, 
        color: '#6c757d', 
        lineHeight: 1.4,
        fontWeight: 400,
        display: 'block'
      }}>
        *This quote is based on the current indicative exchange rate. The actual rate applied to your withdrawal will be determined at the time of processing and may differ. Rate includes all exchange fees.
      </Text>
    </div>
  );
}

const styles = theme => ({
  headerWrapper: {
    display: 'flex',
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 48,
  },
  headerWrapperAddEditForm: {
    display: 'flex',
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 26,
    padding: '0 40px',
  },
  headerBackIcon: { fontSize: 14, zIndex: 99, cursor: 'pointer' },
  withdrawFromWrapper: {
    border: '1px solid #DADADA',
    padding: '12px 14px',
    marginTop: 10,
    borderRadius: 8,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 90,
    [theme.breakpoints.down(1050)]: {
      height: 100,
    },
    [theme.breakpoints.down(980)]: {
      height: 90,
    },
  },
  withdrawFromInfoWrapper: {
    textTransform: 'uppercase',
    display: 'flex',
    flexDirection: 'column',
    // gap: 3,
  },
  currencyDescription: {
    fontSize: 10,
  },
  currencyAvailableBalance: {
    fontSize: 14,
    color: theme.palette.primary.main,
  },
  currencyConvBalance: {
    fontSize: 12,
    color: '#777777',
  },

  withdrawToWrapper: {
    border: '1px solid #DADADA',
    padding: '12px 14px',
    marginTop: 10,
    borderRadius: 8,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: 90,
    [theme.breakpoints.down(1050)]: {
      height: 100,
    },
    [theme.breakpoints.down(980)]: {
      height: 90,
    },
  },
  feeWrapper: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'end',
  },
  feeAmountText: {
    color: theme.palette.primary.main,
    marginLeft: 8,
    fontSize: 14,
  },
  exchangeRateWrapper: {
    backgroundColor: '#ffffff',
    border: '1px solid #e0e4e7',
    borderRadius: 12,
    padding: theme.spacing(3),
    marginTop: theme.spacing(2),
    marginBottom: theme.spacing(2),
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
  },
  exchangeRateItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing(1.5, 0),
    '&:last-child': {
      paddingBottom: 0,
    },
  },
  exchangeRateLabel: {
    fontSize: 14,
    color: theme.palette.grey[700],
    fontWeight: 500,
  },
  exchangeRateValue: {
    fontSize: 14,
    fontWeight: 600,
    color: theme.palette.text.primary,
  },
  exchangeRateDisclaimer: {
    marginTop: 16,
    padding: '12px 16px',
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    border: '1px solid #e9ecef',
  },
  primaryColor: theme.palette.primary.main,
  exchangeQuoteBackground: theme.palette.primary.main + '0A', // 4% opacity
  // Confirm page exchange rate container styles - matching ConfirmPageNew exactly
  confirmExchangeWrapper: {
    margin: '24px 0',
    border: '1px solid #E5E5EA',
    borderRadius: 16,
    padding: '24px',
    backgroundColor: '#FAFAFA',
  },
  confirmExchangeItemWrapper: {
    marginTop: 16,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    '&:first-child': {
      marginTop: 0,
    },
  },
  confirmExchangeValueWrapper: {
    minWidth: '50%',
    textAlign: 'right',
  },
  confirmExchangeValue: {
    fontSize: 14,
    fontWeight: 500,
    wordBreak: 'break-word',
  },
});
class WithdrawForm extends Component {
  constructor(props) {
    super(props);
    this.handleButtonPress = this.handleButtonPress.bind(this);
  }

  // Helper method to get smart account display name
  getAccountDisplayName = (account) => {
    if (!account) return '';
    
    // For crypto accounts, use existing logic
    if (account.address) {
      return account.name || account.address;
    }
    
    // For bank accounts, use smart display
    const smartDisplay = getSmartBankAccountDisplay(account);
    return smartDisplay.primaryText;
  };

  shouldShowZoneSelection = () => {
    const { selectedAccount } = this.state;
    const { settingsConfig } = this.props;
    const bankConfig = settingsConfig?.bank;

    if (!selectedAccount || !bankConfig) {
      return false;
    }

    return shouldShowZoneSelector(bankConfig, selectedAccount);
  };

  handleZoneSelect = (zone) => {
    this.setState({ selectedZone: zone });
  };

  getAvailableZones = () => {
    const { selectedAccount } = this.state;
    const { settingsConfig } = this.props;
    const bankConfig = settingsConfig?.bank;

    if (!selectedAccount || !bankConfig) {
      return [];
    }

    const country = selectedAccount.branch_address?.country || selectedAccount.country;
    const bankCurrency = selectedAccount.bank_currency || selectedAccount.currency;

    return getAvailableZonesForCountry(bankConfig, country, bankCurrency);
  };

  state = {
    formState: '',
    result: null,
    withdrawCurrency: '',
    hasTrustline: true,
    showTrustlineError: false,
    enableWithdraw: true,
    selectedAccount: null,
    allowCryptoBankWithdraw: Boolean(
      this.props?.actionsConfig?.withdraw?.config?.cryptoBankSupport?.some(
        item => item === this.props?.currency?.currency?.code,
      ),
    ),
    cryptoBankWithdrawAdd: false,
    pollingInterval: null,
    newlyAddedAccountId: null, // Track newly added account
    editingAccount: null, // Track account being edited separately from selected account
    selectedZone: null, // Track selected zone for withdrawal (ACH, WIRE, etc.)
  };

  setShowTrustlineError = value => this.setState({ showTrustlineError: value });

  setEnableWithdraw = value => this.setState({ enableWithdraw: value });

  componentDidMount() {
    this.setState({ withdrawCurrency: this.props.currency.currency });
    // Check for pending accounts and start polling if needed
    this.checkForPendingAccounts();
  }

  componentWillUnmount() {
    // Clean up polling interval when component unmounts
    this.stopPolling();
  }

  // Start polling for bank accounts updates
  startPolling = () => {
    // Only start if not already polling
    if (!this.state.pollingInterval) {
      const interval = setInterval(() => {
        this.props.fetchData('bankAccounts');
      }, 1000); // Poll every second
      this.setState({ pollingInterval: interval });
    }
  }

  // Stop polling for bank accounts updates
  stopPolling = () => {
    if (this.state.pollingInterval) {
      clearInterval(this.state.pollingInterval);
      this.setState({ pollingInterval: null });
    }
  }

  // Check for pending accounts and manage polling accordingly
  checkForPendingAccounts = () => {
    const { withdrawCurrency } = this.state;
    const { userBankAccounts, settingsConfig } = this.props;
    const bankConfig = settingsConfig?.bank || {};
    const isV2 = isV2Config(bankConfig);
    
    // Check if verification is required based on config
    const requireVerification = this.props.actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false;
    
    // Only proceed with polling if verification is required
    if (!requireVerification) {
      this.stopPolling();
      return;
    }
    
    if (!userBankAccounts || !userBankAccounts.items) return;
    
    // Check for pending bank accounts
    const pendingAccounts = userBankAccounts.items.filter(acc => {
      if (acc.action !== 'withdraw' || acc.status !== 'pending') {
        return false;
      }

      // Manual-processing accounts should not block withdrawals
      if (requiresManualWithdrawal(bankConfig, acc)) {
        return false;
      }

      if (!withdrawCurrency) {
        return true;
      }

      if (isV2) {
        if (acc.bank_currency) {
          const supportedBankCurrencies = getAvailableSourceCurrencies(
            bankConfig,
            withdrawCurrency.code,
            'withdraw'
          );
          return supportedBankCurrencies.includes(acc.bank_currency);
        }
      }

      return acc.currencies.findIndex(
        curr => curr.code === withdrawCurrency.code
      ) !== -1;
    });
    
    const hasPendingAccounts = pendingAccounts.length > 0;
    
    // Start or stop polling based on whether there are pending accounts
    if (hasPendingAccounts) {
      this.startPolling();
    } else {
      this.stopPolling();
    }
  }

  // Add handleDeleteAccount method
  handleDeleteAccount = async (account) => {
    // Always use bankAccounts for withdrawal form since we're deleting bank accounts
    const accountType = 'bankAccounts';
    
    try {
      // Use the deleteItem function directly from util/rehive
      // Import is now at the top of the file
      
      // Delete the account - explicitly use 'bankAccounts'
      await deleteItem(accountType, account.id);
      
      // If the deleted account was selected, reset selection
      if (this.state.selectedAccount && this.state.selectedAccount.id === account.id) {
        this.setState({ selectedAccount: null });
      }
      
      // Refresh the accounts list after deletion
      this.props.fetchData('bankAccounts');
    } catch (error) {
      console.error('Error deleting account:', error);
    }
  }

  componentDidUpdate(prevProps) {
    const currencyChanged =
      prevProps.currency?.currency?.code !==
      this.props.currency?.currency?.code;
    if (currencyChanged && this.withdrawForm) {
      this.setState({
        withdrawCurrency: this.props.currency.currency,
        cryptoBankWithdrawAdd: false,
        selectedAccount: null,
        editingAccount: null,
        allowCryptoBankWithdraw: Boolean(
          this.props?.actionsConfig?.withdraw?.config?.cryptoBankSupport?.some(
            item => item === this.props?.currency?.currency?.code,
          ),
        ),
      });
      const { formState } = this.state;
      if (formState === 'result') {
        this.setState({ formState: '' });
        this.withdrawForm.resetForm();
      } else {
        this.withdrawForm.validateForm();
      }
    }
    
    // Check if bank accounts have changed
    const bankAccountsChanged = 
      JSON.stringify(prevProps.userBankAccounts?.items) !== 
      JSON.stringify(this.props.userBankAccounts?.items);
    
    if (bankAccountsChanged) {
      // Check for pending accounts and update polling
      this.checkForPendingAccounts();
      
      // Auto-select newly added account if we have one marked
      if (this.state.newlyAddedAccountId) {
        const newAccount = this.props.userBankAccounts?.items?.find(
          acc => acc.id === this.state.newlyAddedAccountId
        );
        if (newAccount) {
          this.setState({ 
            selectedAccount: newAccount,
            newlyAddedAccountId: null // Clear the flag
          });
        }
      }
      
      // Update selectedAccount if its status has changed (e.g., from pending to verified)
      if (this.state.selectedAccount) {
        const updatedAccount = this.props.userBankAccounts?.items?.find(
          acc => acc.id === this.state.selectedAccount.id
        );
        if (updatedAccount && updatedAccount.status !== this.state.selectedAccount.status) {
          // Account status has changed, update the selectedAccount in state
          this.setState({ selectedAccount: updatedAccount });
        }
      }
      
      // Validate form if needed
      if (this.withdrawForm) {
        this.withdrawForm.validateForm();
      }
    }
    
    try {
      if (
        get(prevProps, ['cryptoAccounts', 'items', 'length']) !==
          get(this.props, ['cryptoAccounts', 'items', 'length']) ||
        get(prevProps, ['userBankAccounts', 'items', 'length']) !==
          get(this.props, ['userBankAccounts', 'items', 'length'])
      ) {
        if (this.withdrawForm) {
          this.withdrawForm.validateForm();
        }
      }
    } catch (e) {}
  }

  async handleFormSubmit(props) {
    const { values, setSubmitting } = props; // FormikProps
    const { selectedAccount, withdrawCurrency, allowCryptoBankWithdraw } =
      this.state;
    const { currency, services, crypto, rates, profile } = this.props;
    let { amount, display } = values;
    setSubmitting(true);
    let response = null;

    const isCrypto = Boolean(currency.crypto);
    // Check if this is a bank withdrawal for a crypto currency
    const isBankWithdraw = allowCryptoBankWithdraw && selectedAccount?.bank_name;

    amount = new Big(parseFloat(amount));
    if (
      services?.conversion_service &&
      rates.rates &&
      rates.displayCurrency.code &&
      display
    ) {
      const convRate = calculateRate(
        currency?.currency?.code,
        rates.displayCurrency.code,
        rates.rates,
      );
      amount = amount / convRate;
    }
    amount = amount * 10 ** currency.currency.divisibility;
    amount = parseInt(amount);

    try {
      // Check if this withdrawal requires manual processing based on config flags
      const isManualWithdrawal = requiresManualWithdrawal(
        this.props.settingsConfig?.bank,
        selectedAccount,
        this.state.selectedZone
      );

      if (isManualWithdrawal && (!isCrypto || isBankWithdraw)) {
        // Create a transfer instead of a debit for MANUAL zone withdrawals
        const bankConfig = this.props.settingsConfig?.bank;
        const manualConfig = bankConfig?.manualProcessing || bankConfig?.actionOverrides?.withdraw?.manualProcessing;
        const operationalAccount = manualConfig?.operationalAccount;

        if (!operationalAccount) {
          throw new Error('Manual withdrawal processing requires an operational account to be configured in bankConfig.manualProcessing.operationalAccount');
        }

        // Get subtype pair from config or use defaults
        const debitSubtype = manualConfig?.debitSubtype || 'withdraw_transfer';
        const creditSubtype = manualConfig?.creditSubtype || 'deposit_transfer';

        const transferPayload = {
          debit_account: currency.account,
          credit_account: operationalAccount,
          amount: amount,
          currency: currency?.currency?.code,
          debit_subtype: debitSubtype,
          credit_subtype: creditSubtype,
          debit_metadata: {
            native_context: {
              secondary_status: 'pending',
              external_withdrawal: {
                destination_account: selectedAccount,
              },
              account: selectedAccount,
              type: 'fiat',
            },
            rehive_context: {
              account: selectedAccount,
              type: 'fiat',
            }
          },
          credit_metadata: {
            native_context: {
              external_withdrawal: {
                source_user: {
                  first_name: profile?.first_name,
                  last_name: profile?.last_name,
                  email: profile?.email,
                  mobile_number: profile?.mobile_number,
                },
              }
            }
          }
        };

        response = await createTransfer(transferPayload);
      } else {
        // Regular withdrawal flow using createDebit
        const withdrawMetadata = {
          account: selectedAccount,
          // Use 'fiat' type for bank withdrawals even if currency is crypto
          type: isCrypto && !isBankWithdraw ? 'crypto' : 'fiat',
        };

        let payload = {
          amount,
          metadata: {
            native_context: withdrawMetadata,
            rehive_context: withdrawMetadata,
          },
          currency: currency?.currency?.code,
          account: currency.account,
          // Use bank config to determine subtype for cross-currency withdrawals
          subtype: getWithdrawSubtype(
            this.props.settingsConfig?.bank,
            selectedAccount,
            this.props.withdrawSubtypeConfig,
            isCrypto,
            isBankWithdraw,
            this.state.selectedZone
          ),
        };
        response = await createDebit(payload);
      }

      this.props.onSuccess();
      this.setState({ formState: 'result', result: response });
    } catch (error) {
      console.log(error);
      this.setState({ formState: 'result', result: error });
    }
    setSubmitting(false);
  }

  handleButtonPress(props, type) {
    props && props.setStatus({ error: '' });
    const { formState } = this.state;
    let nextFormState = formState;

    switch (formState) {
      case 'confirm':
        if (type === 'confirm') {
          this.handleFormSubmit(props);
        } else {
          // Navigate back to zone selection if it was shown
          const needsZoneSelection = this.shouldShowZoneSelection();
          if (needsZoneSelection && this.state.selectedZone) {
            nextFormState = 'zoneSelection';
          } else {
            nextFormState = '';
          }
        }
        break;
      case 'result':
        nextFormState = '';
        if (type === 'success') {
          this.props.handleStateChange({ state: '' });
        }
        break;
      case 'accountSelection':
        nextFormState = type;
        break;
      case 'zoneSelection':
        if (type === 'confirm') {
          nextFormState = 'confirm';
        } else {
          nextFormState = '';
        }
        break;
      default:
        if (type === 'add') {
          nextFormState = 'add';
        } else if (type === 'accountSelection' || type === 'help') {
          nextFormState = type;
        } else {
          // Check if we need to show zone selection
          const needsZoneSelection = this.shouldShowZoneSelection();
          if (needsZoneSelection) {
            nextFormState = 'zoneSelection';
          } else {
            nextFormState = 'confirm';
          }
        }
        break;
    }
    
    this.setState({ formState: nextFormState }, () => {
      // Only check for pending accounts if verification is required
      const requireVerified = this.props.actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false;
      if (requireVerified) {
        this.checkForPendingAccounts();
      } else {
        this.stopPolling(); // Make sure polling is stopped if not required
      }
    });
  }

  getWithdrawAccounts = isCrypto => {
    const { allowCryptoBankWithdraw, withdrawCurrency } = this.state;
    const { userBankAccounts, cryptoAccounts, currency, actionsConfig, settingsConfig } = this.props;
    const requireVerified = actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false;
    const bankConfig = settingsConfig?.bank || {};
    const isV2 = isV2Config(bankConfig);
    let _withdrawAccounts = [];
    if (allowCryptoBankWithdraw || !isCrypto) {
      // Mark bank accounts with _accountType for identification
      const bankAccounts = userBankAccounts.items.filter(
          acc => {
            const isWithdrawAction = acc.action === 'withdraw';
            const isManualProcessing = requiresManualWithdrawal(bankConfig, acc);
            const isVerifiedIfNeeded = (
              !requireVerified ||
              acc.status === 'verified' ||
              isManualProcessing
            );
            
            // ============================================================================
            // V2 BEHAVIOR: Filter by bank_currency compatibility instead of currency attachment
            // V1 BEHAVIOR: Filter by attached currencies (legacy)
            // ============================================================================
            let matchesCurrency = false;
            
            if (isV2) {
              // V2: Check if this app currency can use this bank account's bank_currency
              if (acc.bank_currency) {
                // Get the list of bank currencies that this app currency can use for withdrawals
                const supportedBankCurrencies = getAvailableSourceCurrencies(bankConfig, withdrawCurrency.code, 'withdraw');
                // Account matches if its bank_currency is supported by the app currency
                matchesCurrency = supportedBankCurrencies.includes(acc.bank_currency);
              } else {
                // Fallback: If no bank_currency set, use legacy currency attachment check
                matchesCurrency = acc.currencies.findIndex(
                  curr => curr.code === withdrawCurrency.code,
                ) !== -1;
              }
            } else {
              // V1: Use legacy currency attachment filtering
              matchesCurrency = acc.currencies.findIndex(
                curr => curr.code === withdrawCurrency.code,
              ) !== -1;
            }


            return isWithdrawAction && isVerifiedIfNeeded && matchesCurrency;
          }
        ).map(acc => ({
          ...acc,
          _accountType: 'bank'
        })); // Add type marker
      _withdrawAccounts = _withdrawAccounts.concat(bankAccounts);
    }
    
    // Add crypto accounts when isCrypto is true and currency is not in hideCryptoAccounts
    const hideCryptoAccounts = actionsConfig?.withdraw?.config?.hideCryptoAccounts || [];
    const isCryptoHidden = hideCryptoAccounts.includes(currency.currency?.code);
    if (isCrypto && !isCryptoHidden) {
      const cryptoAccountsList = cryptoAccounts.items.filter(
        acc => acc.crypto_type === currency.crypto?.blockchain,
      ).map(acc => ({ ...acc, _accountType: 'crypto' })); // Add type marker
      _withdrawAccounts = _withdrawAccounts.concat(cryptoAccountsList);
    }
    
    return _withdrawAccounts;
  };

  // Get all accounts including pending ones for display purposes
  getAllWithdrawAccounts = isCrypto => {
    const { allowCryptoBankWithdraw, withdrawCurrency } = this.state;
    const { userBankAccounts, cryptoAccounts, currency, settingsConfig } = this.props;
    const bankConfig = settingsConfig?.bank || {};
    const isV2 = isV2Config(bankConfig);
    
    let _allAccounts = [];
    if (allowCryptoBankWithdraw || !isCrypto) {
      // Include all bank accounts (verified, pending, and declined) with type marker
      const bankAccounts = userBankAccounts.items.filter(
          acc => {
            const isWithdrawAction = acc.action === 'withdraw';
            
            // Use the same V2/V1 filtering logic as getWithdrawAccounts
            let matchesCurrency = false;
            
            if (isV2) {
              // V2: Check if this app currency can use this bank account's bank_currency
              if (acc.bank_currency) {
                // Get the list of bank currencies that this app currency can use for withdrawals
                const supportedBankCurrencies = getAvailableSourceCurrencies(bankConfig, withdrawCurrency.code, 'withdraw');
                // Account matches if its bank_currency is supported by the app currency
                matchesCurrency = supportedBankCurrencies.includes(acc.bank_currency);
              } else {
                // Fallback: If no bank_currency set, use legacy currency attachment check
                matchesCurrency = acc.currencies.findIndex(
                  curr => curr.code === withdrawCurrency.code,
                ) !== -1;
              }
            } else {
              // V1: Use legacy currency attachment filtering
              matchesCurrency = acc.currencies.findIndex(
                curr => curr.code === withdrawCurrency.code,
              ) !== -1;
            }
            
            return isWithdrawAction && matchesCurrency;
          }
        ).map(acc => ({ ...acc, _accountType: 'bank' })); // Add type marker
      _allAccounts = _allAccounts.concat(bankAccounts);
    }
    if (isCrypto) {
      const cryptoAccountsList = cryptoAccounts.items.filter(
        acc => acc.crypto_type === currency.crypto?.blockchain,
      ).map(acc => ({ ...acc, _accountType: 'crypto' })); // Add type marker
      _allAccounts = _allAccounts.concat(cryptoAccountsList);
    }
    return _allAccounts;
  };

  renderWithdraw(props, isCrypto) {
    const {
      selectedAccount,
      withdrawCurrency,
      hasTrustline,
      showTrustlineError,
      enableWithdraw,
      allowCryptoBankWithdraw,
    } = this.state;
    const {
      currency,
      actionsConfig,
      crypto,
      currencies,
      services,
      rates,
      tierFees,
      profile,
      colors,
      accountFees,
      groupFees,
      settingsConfig,
      companyCurrencies,
      companyCurrenciesLoading,
    } = this.props;
    const { withdraw: withdrawConfig } = actionsConfig;
    const { config } = withdrawConfig;
    const { infoMessage = 'withdraw_info' } = config;
    const withdrawAccounts = this.getWithdrawAccounts(isCrypto);
    const allAccounts = this.getAllWithdrawAccounts(isCrypto);
    const bankConfig = settingsConfig?.bank || {};
    
    // Check if there are pending accounts
    const manualAccountIds = new Set(
      allAccounts
        .filter(acc => acc._accountType === 'bank' && requiresManualWithdrawal(bankConfig, acc))
        .map(acc => acc.id)
    );

    const pendingAccounts = allAccounts.filter(
      acc => acc.status === 'pending' && !manualAccountIds.has(acc.id)
    );
    const hasPendingAccounts = pendingAccounts.length > 0;
    
    // Check if there are declined accounts
    const declinedAccounts = allAccounts.filter(acc => acc.status === 'declined');
    const hasDeclinedAccounts = declinedAccounts.length > 0;

    // Only start polling if verification is required
    const requireVerified = this.props.actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false;
    if (requireVerified && hasPendingAccounts) {
      this.startPolling();
    } else {
      this.stopPolling();
    }

    if (withdrawAccounts.length && !selectedAccount) {
      this.setState({ selectedAccount: withdrawAccounts[0] });
      return;
    }
    const showWithdrawCurrency = Boolean(
      withdrawConfig?.config?.pairs?.length &&
        withdrawConfig?.config?.pairs?.filter(
          pair => pair.split(':')[0] === currency?.currency?.code,
        ).length > 0,
    );
    let withdrawCurrencies = [
      {
        label: getCurrencyCode(currency.currency),
        value: currency.currency,
        id: currency?.currency?.code,
      },
    ];
    try {
      if (showWithdrawCurrency) {
        const extraCurrencies = withdrawConfig.config.pairs
          .filter(pair => pair.split(':')[0] === currency?.currency?.code)
          .map(pair => {
            const code = pair.split(':')[1];
            const currency = currencies.items.find(
              currency => currency?.currency?.code === code,
            );
            if (currency) {
              return {
                id: code,
                label: code,
                value: currency.currency,
              };
            }
            return null;
          })
          .filter(item => item);
        withdrawCurrencies = withdrawCurrencies.concat(extraCurrencies);
      }
    } catch (e) {}
    
    // Check if this is a bank withdrawal for a crypto currency
    const isBankWithdraw = allowCryptoBankWithdraw && selectedAccount?.bank_name;
    
    // Use the correct withdrawal type based on the account type and bank config
    const withdrawType = getWithdrawSubtype(
      this.props.settingsConfig?.bank, 
      selectedAccount, 
      this.props.withdrawSubtypeConfig,
      isCrypto,
      isBankWithdraw,
      null // Fee calculation or other contexts don't need payment method
    );
    
    const fees = getFees(
      tierFees,
      withdrawType,
      currency,
      accountFees,
      groupFees,
    );
    const amountInputProps = {
      services,
      formikProps: props,
      currency,
      enableMax: true,
      subtype: withdrawType,
      fees,
    };

    const trustlineHook = [
      hasTrustline,
      hasTrustline => this.setState({ hasTrustline }),
    ];

    const classes = this.props.classes;

    let amountValue = props.values.amount;
    let amountString = '';
    let amountConvString = '';
    const { hasConversion } = rates;

    // Calculate conversion rate
    let convRate = 1;
    if (hasConversion) {
      convRate = calculateRate(
        currency?.currency?.code,
        rates.displayCurrency.code,
        rates.rates,
      );
    }
    amountString = formatAmountString(amountValue, currency.currency);
    if (
      hasConversion &&
      convRate &&
      currency?.currency?.code !== rates?.displayCurrency?.code
    ) {
      amountConvString =
        '~' + formatAmountString(amountValue * convRate, rates.displayCurrency);
    }

    const { feeString, feeConvString } = _useFeeWithConversion(
      amountValue,
      tierFees,
      currency,
      withdrawType,
      convRate,
      rates.displayCurrency,
      accountFees,
      groupFees,
    );

    // Check if zone selection is needed but not yet selected
    const needsZoneSelection = this.shouldShowZoneSelection();
    const hasSelectedZone = this.state.selectedZone;

    // Don't display fee if multiple zones are available but none is selected yet
    let fee;
    if (feeString && !(needsZoneSelection && !hasSelectedZone)) {
      fee = feeString;
      if (feeConvString && props.values.display) {
        fee = feeConvString.replace('~', '');
      }
    }
    const isRtl = document.dir === 'rtl';

    const globalHideFields = settingsConfig?.bank?.hideFields || [];
    const actionHideFields = actionsConfig?.withdraw?.config?.hideBankFields || [];

    const hideFields = Array.from(new Set([...globalHideFields, ...actionHideFields]));

    const {
      name,
      number,
      type,
      bank_name,
      routing_number,
      bank_code,
      branch_code,
      swift,
      iban,
      bic,
    } = selectedAccount || {};

    let groupItemsExtra = [
      {
        id: 1,
        labelId: 'account_details',
        items: [],
      },
      {
        id: 2,
        labelId: 'bank_details',
        items: [],
      },
    ];

    if (isCrypto && !isBankWithdraw) {
      groupItemsExtra[0].items.push({
        id: 'account',
        labelId: 'address',
        value: selectedAccount?.address,
      });

      if (selectedAccount?.crypto_type === 'stellar') {
        groupItemsExtra[0].items.push({
          labelId: 'memo',
          value: selectedAccount?.metadata?.memo ?? 'Warning - no memo!',
          horizontal: true,
        });
      }
    } else {
      if (bank_name) {
        groupItemsExtra[1].items.push({
          id: 'bank_name',
          labelId: 'bank_name',
          value: bank_name,
          horizontal: true,
        });
      }
      if (name) {
        groupItemsExtra[0].items.push({
          id: 'bank_name',
          labelId: 'to_account',
          value: bank_name,
          value2: number,
          horizontal: true,
        });
        groupItemsExtra[1].items.push({
          id: 'bank_name',
          labelId: 'to_account',
          value: bank_name,
          horizontal: true,
        });
      }
      if (number) {
        groupItemsExtra[1].items.push({
          id: 'number',
          labelId: 'account_number',
          value: number,
          horizontal: true,
        });
      }
      if (type) {
        groupItemsExtra[1].items.push({
          id: 'type',
          labelId: 'type',
          value: type,
          horizontal: true,
        });
      }
      if (branch_code) {
        groupItemsExtra[1].items.push({
          id: 'branch_code',
          labelId: 'branch_code',
          value: branch_code,
          horizontal: true,
        });
      }
      if (bank_code) {
        groupItemsExtra[1].items.push({
          id: 'bank_code',
          labelId: 'bank_code',
          value: bank_code,
          horizontal: true,
        });
      }
      if (swift) {
        groupItemsExtra[1].items.push({
          id: 'swift',
          labelId: 'swift',
          value: swift,
          horizontal: true,
        });
      }
      if (iban) {
        groupItemsExtra[1].items.push({
          id: 'iban',
          labelId: 'iban',
          value: iban,
          horizontal: true,
        });
      }
      if (routing_number) {
        groupItemsExtra[1].items.push({
          id: 'routing_number',
          labelId: 'routing_number',
          value: routing_number,
          horizontal: true,
        });
      }
      if (bic) {
        groupItemsExtra[1].items.push({
          id: 'bic',
          labelId: 'bic',
          value: bic,
          horizontal: true,
        });
      }
    }

    let bankDetailsFields = [
      { id: 'name', labelId: 'account_name', value: name },
      { id: 'number', labelId: 'account_number', value: number },
      { id: 'type', labelId: 'type', value: type },
      { id: 'bank_name', labelId: 'bank_name', value: bank_name },
      { id: 'routing_number', labelId: 'routing_number', value: routing_number },
      { id: 'bank_code', labelId: 'bank_code', value: bank_code },
      { id: 'branch_code', labelId: 'branch_code', value: branch_code },
      { id: 'swift', labelId: 'swift', value: swift },
      { id: 'iban', labelId: 'iban', value: iban },
      { id: 'bic', labelId: 'bic', value: bic },
    ];

    bankDetailsFields = bankDetailsFields.filter(
      field => !hideFields.includes(field.id) && field.value,
    );

    bankDetailsFields.forEach(field => {
      groupItemsExtra[1].items.push({
        id: field.id,
        labelId: field.labelId,
        value: field.value,
        horizontal: true,
      });
    });

    return (
      <React.Fragment>
        <PageContent>
          <PageTitle
            titleId="withdraw_funds"
            // back={showBackButton}
            // handleBack={handleBack}
            actions={
              <View
                fD="row"
                aI="center"
                style={{ cursor: 'pointer' }}
                onClick={() => this.handleButtonPress(props, 'help')}>
                {
                  <Text
                    color="primary"
                    style={{
                      textDecoration: 'underline',
                      fontSize: 14,
                    }}
                    id="need_help"
                  />
                }
                <Help
                  style={{
                    [isRtl ? 'marginRight' : 'marginLeft']: 8,
                    color: colors.primary,
                    fontSize: 20,
                  }}
                />
              </View>
            }
          />
          {infoMessage && <Info mb={4} mt={-1} id={infoMessage} />}
          
          {/* Combined notification for pending and declined accounts */}
          {/* Conditionally render based on flag AND existence of pending/declined */}
          {(hasPendingAccounts || hasDeclinedAccounts) &&
            (this.props.actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false) && (
            <Box 
              mb={4}
              style={{
                borderRadius: 15,
                backgroundColor: 'rgb(50, 121, 174, 0.1)',
                border: '1px solid rgb(50, 121, 174)',
                padding: '16px',
              }}
            >
              <View 
                fD={window.innerWidth < 600 ? 'column' : 'row'}
                aI={window.innerWidth < 600 ? 'flex-start' : 'center'}
                jC="space-between"
                w="100%"
              >
                <View 
                  fD="row" 
                  aI="center" 
                  style={{ 
                    marginBottom: window.innerWidth < 600 ? 12 : 0 
                  }}
                >
                  <Icon
                    circled={false}
                    icon="information"
                    size={20}
                    color="info"
                    style={{ 
                      marginRight: 12,
                      flexShrink: 0
                    }}
                  />
                  <Text
                    display="inline"
                    style={{ 
                      color: 'rgb(50, 121, 174)', 
                      fontSize: 14,
                    }}
                  >
                    <Text display="inline" bold myColor="info">
                      Info:{' '}
                    </Text>
                    <Text 
                      display="inline"
                      id="bank_accounts_status" 
                      fallback="You have bank accounts that require attention. View your accounts for details."
                      myColor="info"
                    />
                  </Text>
                </View>
                <Button
                  variant="text"
                  color="primary"
                  style={{ 
                    marginLeft: window.innerWidth < 600 ? 0 : 'auto', 
                    fontSize: 14, 
                    padding: '0 8px', 
                    fontWeight: 500,
                    whiteSpace: 'nowrap'
                  }}
                  onClick={() => this.handleButtonPress(props, 'accountSelection')}
                  id="view_bank_accounts"
                  fallback="View accounts"
                />
              </View>
            </Box>
          )}
          
          <Grid container spacing={3} style={{ marginBottom: 4 }}>
            <Grid item md={6} xs={12}>
              <CardWithLabel id="withdraw_from">
                <CardContent
                  image={
                    <CurrencyBadge
                      currency={currency.currency}
                      radius={12}
                      style={{ padding: 0 }}
                    />
                  }>
                  <Box className={classes.withdrawFromInfoWrapper}>
                    <WalletCardContent wallet={currency} rates={rates} />
                  </Box>
                </CardContent>
              </CardWithLabel>
            </Grid>
            <Grid item md={6} xs={12}>
              <CardWithLabel
                id="withdraw_to"
                onClick={() =>
                  this.handleButtonPress(props, 'accountSelection')
                }>
                <AccountSelectingCard
                  currency={withdrawCurrency}
                  trustlineHook={trustlineHook}
                  crypto={crypto}
                  data={withdrawAccounts}
                  type={isCrypto ? 'crypto' : 'fiat'}
                  selectedAccount={selectedAccount}
                  badgeRightAlign={true}
                  setShowTrustlineError={this.setShowTrustlineError}
                  services={services}
                  user={profile?.items}
                  disableHover={true}
                  requireVerifiedBankAccountForWithdraw={this.props.actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false}
                  showEditForVerified={true}
                  bankConfig={settingsConfig?.bank}
                />
              </CardWithLabel>
              {showTrustlineError && (
                <View fD="row" aI="center" mt={0.5}>
                  <Icon
                    icon="error"
                    color="#FF4C6F"
                    circled={false}
                    style={{ marginRight: 12 }}
                  />
                  <Text
                    id="stellar_trustline_required"
                    c="#FF4C6F"
                    variant="body2"
                  />
                </View>
              )}
              {!withdrawAccounts.length && hasPendingAccounts && !isCrypto && (
                <View fD="row" aI="center" mt={1}>
                  <Icon
                    icon="info"
                    color="#FAAD14"
                    circled={false}
                    style={{ marginRight: 12, fontSize: 16 }}
                  />
                  <Text
                    id="no_verified_accounts"
                    variant="body2"
                    style={{ color: '#262626', fontSize: 12 }}
                    fallback="Only verified bank accounts can be used for withdrawals. Add a new account or wait for verification to complete."
                  />
                </View>
              )}
            </Grid>
          </Grid>
          <AmountInput {...amountInputProps} />
          {fee && (
            <Box className={classes.feeWrapper}>
              <Text width="initial" s={14} id="fee" />
              <Text className={classes.feeAmountText} width="initial">
                - {fee}
              </Text>
            </Box>
          )}
          {/* Display exchange rate for cross-currency withdrawals */}
          <ExchangeRateDisplay
            selectedAccount={selectedAccount}
            currency={currency}
            companyCurrencies={companyCurrencies}
            companyCurrenciesLoading={companyCurrenciesLoading}
            classes={classes}
            amount={props.values.amount}
            bankConfig={settingsConfig?.bank}
            selectedZone={this.state.selectedZone}
            conversionRates={rates}
          />
          {/* <LimitsList
            tier={get(tier, ['items', 0], null)}
            subtype={isCrypto ? 'send' : 'withdraw'}
            currency={currency}
          /> */}
          <ErrorOutput>
            {props.touched.amount && props.errors && props.errors.account}
          </ErrorOutput>
        </PageContent>

        <PageButtons
          layout={'vertical'}
          items={[
            {
              id: 'withdraw',
              capitalize: true,
              type: 'submit',
              size: 'large',
              disabled: !props.isValid || !enableWithdraw || !props.values.amount || props.values.amount <= 0,
              onPress: () => this.handleButtonPress(props),
            },
          ]}
        />
      </React.Fragment>
    );
  }

  onAddAccountClickHandle = () => {};

  renderAccountSelection(props, isCrypto) {
    const { currency, services, colors } = this.props;

    const { selectedAccount, allowCryptoBankWithdraw } = this.state;
    const withdrawAccounts = this.getWithdrawAccounts(isCrypto);
    const allAccounts = this.getAllWithdrawAccounts(isCrypto);
    const requireVerified = this.props.actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false;
    const bankConfig = this.props.settingsConfig?.bank || {};

    // Find pending accounts to show with status indicators
    // Exclude manual processing accounts since they're already shown in verified section
    const pendingAccounts = allAccounts.filter(acc => {
      const isManualProcessing = requiresManualWithdrawal(bankConfig, acc);
      return acc.status === 'pending' && !isManualProcessing;
    });
    const hasVerifiedAccounts = withdrawAccounts.length > 0;
    const hasPendingAccounts = pendingAccounts.length > 0;

    // Find declined accounts to show with reasons
    const declinedAccounts = allAccounts.filter(acc => acc.status === 'declined');
    const hasDeclinedAccounts = declinedAccounts.length > 0;


    // Ensure polling is active if there are pending accounts AND verification is required
    if (requireVerified && hasPendingAccounts) {
      this.startPolling();
    } else {
      this.stopPolling();
    }

    const accountSelectorProps = {
      onHelp: () => this.handleButtonPress(props, 'help'),
      isCrypto: isCrypto,
      onBack: () => this.handleButtonPress(props, ''),
      services: services,
      selectedAccount: selectedAccount,
      currency: currency?.currency,
      onAddClick: (cryptoBankWithdrawAdd = false) =>
        this.setState({ cryptoBankWithdrawAdd }, () =>
          this.handleButtonPress(props, 'add'),
        ),
      handleAccountSelection: selectedAccount => {
        this.setState({ selectedAccount, formState: '' });
      },
      onEditAccount: account => {
        // Use the _accountType marker we added when fetching accounts
        // This is reliable since we know the data source
        const isBankAccount = account?._accountType === 'bank';
        this.setState({
          editingAccount: account,
          formState: 'edit',
          cryptoBankWithdrawAdd: isBankAccount
        });
      },
      onDeleteAccount: this.handleDeleteAccount,
      allowCryptoBankWithdraw: allowCryptoBankWithdraw,
      hideCryptoAccounts: this.props.actionsConfig?.withdraw?.config?.hideCryptoAccounts || [],
      colors: colors,
      requireVerifiedBankAccountForWithdraw: requireVerified,
      showEditForVerified: true,
      bankConfig: this.props.settingsConfig?.bank,
    };

    if (requireVerified) {
      // Old layout: Pass separate lists when verification IS required
      accountSelectorProps.accounts = withdrawAccounts; // Verified only
      accountSelectorProps.pendingAccounts = pendingAccounts;
      accountSelectorProps.declinedAccounts = declinedAccounts;
    } else {
      // New layout: Pass all accounts to the 'accounts' prop when verification is NOT required
      accountSelectorProps.accounts = allAccounts;
      // Ensure pending/declined are not passed or are empty for the new layout
      accountSelectorProps.pendingAccounts = [];
      accountSelectorProps.declinedAccounts = [];
    }

    return (
      <>
        <AccountSelector {...accountSelectorProps} />
      </>
    );
  }

  getConfirmMessageId() {
    const { withdrawSubtypeConfig } = this.props;
    
    // Get the current subtype using bank config
    const { selectedAccount, allowCryptoBankWithdraw } = this.state;
    const { settingsConfig, currency } = this.props;
    const isCrypto = checkIfStellar(currency?.currency?.crypto);
    const isBankWithdraw = allowCryptoBankWithdraw && selectedAccount?.bank_name;
    const defaultSubtype = getWithdrawSubtype(
      settingsConfig?.bank, 
      selectedAccount, 
      withdrawSubtypeConfig, 
      isCrypto, 
      isBankWithdraw
    );
    
    // Find the subtype configuration
    const subtypeConfig = withdrawSubtypeConfig?.options?.find(
      subtype => subtype.id === defaultSubtype
    );
    
    // Return the configured confirmMessage or fallback to the default pattern
    return subtypeConfig?.confirmMessage || `${defaultSubtype}_confirmation`;
  }

  getSuccessMessageId() {
    const { withdrawSubtypeConfig } = this.props;
    
    // Get the current subtype using bank config
    const { selectedAccount, allowCryptoBankWithdraw } = this.state;
    const { settingsConfig, currency } = this.props;
    const isCrypto = checkIfStellar(currency?.currency?.crypto);
    const isBankWithdraw = allowCryptoBankWithdraw && selectedAccount?.bank_name;
    const defaultSubtype = getWithdrawSubtype(
      settingsConfig?.bank, 
      selectedAccount, 
      withdrawSubtypeConfig, 
      isCrypto, 
      isBankWithdraw
    );
    
    // Find the subtype configuration
    const subtypeConfig = withdrawSubtypeConfig?.options?.find(
      subtype => subtype.id === defaultSubtype
    );
    
    // Return the configured successMessage or fallback to the default pattern
    return subtypeConfig?.successMessage || `${defaultSubtype}_success`;
  }

  renderConfirm(props, isCrypto) {
    console.log('🔍 renderConfirm - Current State:', {
      selectedZone: this.state.selectedZone,
      formState: this.state.formState,
      selectedAccountId: this.state.selectedAccount?.id
    });

    const needsZoneSelection = this.shouldShowZoneSelection();
    const { values } = props;
    const { rates, currency, tierFees, accountFees, groupFees, t, settingsConfig, actionsConfig, companyCurrencies, companyCurrenciesLoading } = this.props;
    const { amount, display } = values;
    const { selectedAccount, allowCryptoBankWithdraw } = this.state;
    const {
      name,
      number,
      type,
      bank_name,
      bank_code,
      branch_code,
      branch_address = {},
      routing_number,
      swift,
      iban,
      bic,
      clabe,
      beneficiary_type,
      owner = {},
    } = selectedAccount || {};

    // Apply bank field configuration
    const globalHideFields = settingsConfig?.bank?.hideFields || [];
    const actionHideFields = actionsConfig?.withdraw?.config?.hideBankFields || [];
    const hideFields = Array.from(new Set([...globalHideFields, ...actionHideFields]));

    // Check if this is a bank withdrawal for a crypto currency
    const isBankWithdraw = allowCryptoBankWithdraw && selectedAccount?.bank_name;

    console.log('🔍 Crypto Bank Withdrawal Debug:', {
      isCrypto,
      allowCryptoBankWithdraw,
      isBankWithdraw,
      selectedAccountBankName: selectedAccount?.bank_name,
      selectedAccountType: selectedAccount?.type
    });

    // Use the correct withdrawal type based on the account type and bank config
    const withdrawType = getWithdrawSubtype(
      this.props.settingsConfig?.bank,
      selectedAccount,
      this.props.withdrawSubtypeConfig,
      isCrypto,
      isBankWithdraw,
      this.state.selectedZone // Pass selected zone for fee calculation
    );

    console.log('🔍 Withdrawal Type Detection:', {
      withdrawType,
      selectedZone: this.state.selectedZone,
      selectedAccountBankName: selectedAccount?.bank_name,
      selectedAccountCountry: selectedAccount?.branch_address?.country,
      isBankWithdraw,
    });

    const groupItemsExtra = [
      {
        id: 'account',
        items: [],
      },
      {
        id: 'details',
        title: 'bank_details',
        items: [],
      },
    ];

    if (isCrypto && !isBankWithdraw) {
      groupItemsExtra[0].items.push({
        id: 'account',
        labelId: 'address',
        value: selectedAccount?.address,
      });

      if (selectedAccount?.crypto_type === 'stellar') {
        groupItemsExtra[0].items.push({
          labelId: 'memo',
          value: selectedAccount?.metadata?.memo ?? 'Warning - no memo!',
          horizontal: true,
        });
      }
    } else {
      // Essential bank details only - following fintech best practices
      
      // Always show bank name if available (not typically hidden)
      if (bank_name && !hideFields.includes('bank_name')) {
        groupItemsExtra[1].items.push({
          id: 'bank_name',
          labelId: 'bank_name',
          value: bank_name,
          horizontal: true,
        });
      }
      
      // Show owner name instead of account name - more relevant for user verification
      if (owner && !hideFields.includes('owner_name')) {
        let ownerName = '';
        if (owner.full_name) {
          ownerName = owner.full_name;
        } else if (owner.first_name || owner.last_name) {
          ownerName = `${owner.first_name || ''} ${owner.last_name || ''}`.trim();
        } else if (owner.company_name) {
          ownerName = owner.company_name;
        }
        
        if (ownerName) {
          groupItemsExtra[1].items.push({
            id: 'owner_name',
            labelId: 'account_holder',
            value: ownerName,
            horizontal: true,
          });
        }
      }
      
      // Show account number (unmasked)
      if (number && !hideFields.includes('number')) {
        groupItemsExtra[1].items.push({
          id: 'number',
          labelId: 'account_number',
          value: number,
          horizontal: true,
        });
      }
      
      // Show routing number for ACH transfers (US)
      if (routing_number && !hideFields.includes('routing_number')) {
        groupItemsExtra[1].items.push({
          id: 'routing_number',
          labelId: 'routing_number',
          value: routing_number,
          horizontal: true,
        });
      }
      
      // Show IBAN for SEPA transfers (Europe) - more user-friendly than individual codes
      if (iban && !hideFields.includes('iban')) {
        groupItemsExtra[1].items.push({
          id: 'iban',
          labelId: 'iban',
          value: iban,
          horizontal: true,
          sensitive: true, // Flag for SuccessPage to apply SensitiveText
          showLastDigits: 4, // Show last 4 digits
        });
      }
      
      // Show account type if available
      if (type && !hideFields.includes('type')) {
        groupItemsExtra[1].items.push({
          id: 'type',
          labelId: 'account_type',
          value: type,
          horizontal: true,
        });
      }
      
      // Show bank code if available
      if (bank_code && !hideFields.includes('bank_code')) {
        groupItemsExtra[1].items.push({
          id: 'bank_code',
          labelId: 'bank_code',
          value: bank_code,
          horizontal: true,
        });
      }
      
      // Show branch code if available
      if (branch_code && !hideFields.includes('branch_code')) {
        groupItemsExtra[1].items.push({
          id: 'branch_code',
          labelId: 'branch_code',
          value: branch_code,
          horizontal: true,
        });
      }
      
      // Show SWIFT/BIC for international transfers
      if (swift && !hideFields.includes('swift')) {
        groupItemsExtra[1].items.push({
          id: 'swift',
          labelId: 'swift',
          value: swift,
          horizontal: true,
        });
      }
      
      // Show BIC if different from SWIFT
      if (bic && bic !== swift && !hideFields.includes('bic')) {
        groupItemsExtra[1].items.push({
          id: 'bic',
          labelId: 'bic',
          value: bic,
          horizontal: true,
        });
      }
      
      // Show CLABE for Mexican banks
      if (clabe && !hideFields.includes('clabe')) {
        groupItemsExtra[1].items.push({
          id: 'clabe',
          labelId: 'clabe',
          value: clabe,
          horizontal: true,
        });
      }
      
      // Show beneficiary type if available
      if (beneficiary_type && !hideFields.includes('beneficiary_type')) {
        groupItemsExtra[1].items.push({
          id: 'beneficiary_type',
          labelId: 'beneficiary_type',
          value: beneficiary_type,
          horizontal: true,
        });
      }
      
      // Show branch address if available
      if (branch_address && Object.keys(branch_address).length > 0 && !hideFields.includes('branch_address')) {
        const addressParts = [];
        if (branch_address.line_1) addressParts.push(branch_address.line_1);
        if (branch_address.line_2) addressParts.push(branch_address.line_2);
        if (branch_address.city) addressParts.push(branch_address.city);
        if (branch_address.state_province) addressParts.push(branch_address.state_province);
        if (branch_address.postal_code) addressParts.push(branch_address.postal_code);
        if (branch_address.country) {
          // Convert country code to full name if it's a 2-letter code
          const countryDisplay = branch_address.country.length === 2 
            ? getCountryName(branch_address.country) || branch_address.country 
            : branch_address.country;
          addressParts.push(countryDisplay);
        }
        
        if (addressParts.length > 0) {
          groupItemsExtra[1].items.push({
            id: 'branch_address',
            labelId: 'branch_address',
            value: addressParts.join(', '),
            horizontal: true,
          });
        }
      }
    }

    // Calculate conversion rate
    let convRate = 1;
    const { hasConversion } = rates;

    // Amount
    let amountValue = 0.0;
    let amountString = '';
    let amountConvString = '';
    amountValue = amount;

    if (hasConversion && display) amountValue = amount / convRate;
    else amountValue = amount;

    amountString = formatAmountString(amountValue, currency.currency);
    if (
      hasConversion &&
      convRate &&
      currency?.currency?.code !== rates?.displayCurrency?.code
    ) {
      amountConvString =
        '~' + formatAmountString(amountValue * convRate, rates.displayCurrency);
    }

    let items = [
      {
        id: 'amount',
        labelId: 'withdraw',
        value: amountString,
        value2: amountConvString,
      },
      {
        id: 'recipient',
        label: 'to',
        value: this.getAccountDisplayName(selectedAccount),
        value2: selectedAccount?.address ?? selectedAccount?.number,
      },
    ];

    let itemsExtra = [
      {
        id: 'account',
        labelId: 'account',
        value: currency.account,
        horizontal: true,
        align: 'right',
      },
      {
        id: 'withdraw_amount',
        labelId: 'withdraw_amount',
        value: amountString,
        value2: amountConvString,
      },
    ];

    console.log('🔍 Fee Calculation Debug:', {
      withdrawType,
      amountValue,
      currencyCode: currency?.currency?.code,
      tierFeesCount: tierFees?.length,
      accountFeesCount: accountFees?.length,
      groupFeesCount: groupFees?.length,
    });

    const bankConfig = settingsConfig?.bank;
    const { totalString, fees, totalConvString } = _useFeeWithConversion(
      amountValue,
      tierFees,
      currency,
      withdrawType,
      convRate,
      rates.displayCurrency,
      accountFees,
      groupFees,
      false,
      bankConfig,
    );

    console.log('🔍 Fee Calculation Result:', {
      feesCount: fees.length,
      fees: fees,
      totalString,
    });

    if (fees.length > 0) {
      fees.forEach(fee => {
        // Determine the display label for this fee
        let feeLabel = null;
        let feeLabelId = 'withdrawal_fee';

        if (fee.name) {
          // Special handling for manual processing withdrawal fees
          if (fee.name.includes('send_withdraw')) {
            feeLabelId = 'bank_withdrawal_fee';
          } else {
            // Capitalize and format fee name nicely for non-standard fees
            feeLabel = fee.name.split('_').map(word => {
              // Special case for acronyms
              if (word.toLowerCase() === 'sepa') {
                return 'SEPA';
              }
              if (word.toLowerCase() === 'spei') {
                return 'SPEI';
              }
              return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
            }).join(' ');
          }
        }

        itemsExtra.push({
          id: 'fee',
          label: feeLabel,  // Use label for custom formatted names
          labelId: feeLabel ? undefined : feeLabelId,  // Use labelId for translation keys
          value: fee.feeString,
          value2: fee.feeConvString,
          horizontal: true,
        });
      });
      itemsExtra.push({
        id: 'total_amount',
        labelId: 'total_transaction_amount',
        value: totalString,
        value2: totalConvString,
        horizontal: true,
        bold: true,
      });
    }

    if (this.state.selectedZone || needsZoneSelection) {
      // If no zone is explicitly selected but zone selection is needed, determine the zone from the withdrawal subtype
      let displayZone = this.state.selectedZone;

      if (!displayZone && needsZoneSelection) {
        // Try to determine zone from the withdrawal subtype being used
        const currentSubtype = getWithdrawSubtype(
          this.props.settingsConfig?.bank,
          selectedAccount,
          this.props.withdrawSubtypeConfig,
          isCrypto,
          isBankWithdraw,
          this.state.selectedZone
        );

        // Map subtype back to zone
        if (currentSubtype === 'withdraw_ach') displayZone = 'ACH';
        else if (currentSubtype === 'withdraw_wire') displayZone = 'WIRE';
        else if (currentSubtype === 'withdraw_sepa') displayZone = 'SEPA';
        else if (currentSubtype === 'withdraw_spei') displayZone = 'SPEI';

        console.log('🔍 Fallback Zone Detection:', {
          currentSubtype,
          determinedZone: displayZone
        });
      }

      console.log('🔍 Final Payment Method Decision:', {
        displayZone,
        willShowPaymentMethod: !!displayZone
      });

      if (displayZone) {
        const zoneInfo = getZoneDisplayInfo(
          displayZone,
          this.props.settingsConfig?.bank
        );
        console.log('🔍 Adding Payment Method to Details:', {
          zone: displayZone,
          zoneInfo,
          paymentMethodValue: zoneInfo.name
        });

        itemsExtra.push({
          id: 'payment_method',
          labelId: 'payment_method',
          value: zoneInfo.name,
        });
      }
    }

    console.log('🔍 ConfirmPage Render Debug:', {
      items,
      itemsExtra,
      groupItemsExtra,
      fromAccount: currency.account_label || currency.account_name
    });

    return (
      <ConfirmPage
        pageStyle={{ marginTop: 32 }}
        fromAccount={currency.account_label || currency.account_name}
        handleButtonPress={this.handleButtonPress}
        formikProps={props}
        items={items}
        itemsExtra={itemsExtra}
        groupItemsExtra={groupItemsExtra}
      >
        {/* Exchange Rate Container - positioned above buttons */}
        <ConfirmExchangeRateContainer
          selectedAccount={selectedAccount}
          currency={currency}
          companyCurrencies={companyCurrencies}
          companyCurrenciesLoading={companyCurrenciesLoading}
          amount={amount}
          classes={this.props.classes}
          bankConfig={settingsConfig?.bank}
          selectedZone={this.state.selectedZone}
          conversionRates={rates}
        />
      </ConfirmPage>
    );
  }

  renderResult(formikProps) {
    const { rates, currency, tierFees, accountFees, groupFees, settingsConfig, actionsConfig } = this.props;
    const { result, selectedAccount, allowCryptoBankWithdraw } = this.state;
    const { display } = formikProps.values;
    let { amount } = result;

    if (!amount) {
      amount =
        parseFloat(get(formikProps, ['values', 'amount'])) *
        10 ** currency.currency.divisibility;
    } else {
      amount = amount / 10 ** currency.currency.divisibility;
    }

    const success = result.id || result.status === 'success';
    const account = get(result, ['metadata', 'rehive_context', 'account'], {});
    const resultType = get(result, ['metadata', 'rehive_context', 'type']);
    const isCrypto = resultType === 'crypto';
    const isBankWithdraw = resultType === 'fiat' && allowCryptoBankWithdraw && account?.bank_name;

    let convRate = 0;
    const { hasConversion } = rates;
    if (hasConversion) {
      convRate = calculateRate(
        currency?.currency?.code,
        rates.displayCurrency.code,
        rates.rates,
      );
    }

    // Amount
    let amountValue = 0.0;
    let amountString = '';
    let amountConvString = '';
    amountValue = Math.abs(amount);

    amountString = formatAmountString(amountValue, currency.currency);
    if (
      hasConversion &&
      convRate &&
      currency?.currency?.code !== rates?.displayCurrency?.code
    ) {
      amountConvString =
        '~' +
        formatAmountString(
          (amountValue / 10 ** currency.currency?.divisibility) * convRate,
          rates.displayCurrency,
        );
    }

    let items = [
      {
        id: 'amount',
        label:
          result?.data?.status === 'Pending'
            ? 'withdrawal_initiated'
            : 'withdraw',
        value: amountString,
        value2: amountConvString,
      },
      {
        id: 'recipient',
        label: 'to',
        value: this.getAccountDisplayName(account),
        value2: account?.address ?? (account?.number && account.number.length > 4 ? `••••${account.number.slice(-4)}` : account?.number),
      },
    ];

    let itemsExtra = [
      {
        id: 'account',
        labelId: 'account',
        value: currency.account,
        align: 'right',
      },
      {
        id: 'withdraw_amount',
        labelId: 'withdraw_amount',
        value: amountString,
        value2: amountConvString,
      },
    ];

    // Add payment method if zone selection was available or zone was selected
    const needsZoneSelection = this.shouldShowZoneSelection();
    console.log('🔍 Confirmation Page Debug:', {
      selectedZone: this.state.selectedZone,
      needsZoneSelection,
      selectedAccount: selectedAccount?.id,
      formState: this.state.formState
    });

    console.log('🔍 Payment Method Condition Check:', {
      'this.state.selectedZone': this.state.selectedZone,
      'needsZoneSelection': needsZoneSelection,
      'condition result': this.state.selectedZone || needsZoneSelection
    });

    if (this.state.selectedZone || needsZoneSelection) {
      // If no zone is explicitly selected but zone selection is needed, determine the zone from the withdrawal subtype
      let displayZone = this.state.selectedZone;

      if (!displayZone && needsZoneSelection) {
        // Try to determine zone from the withdrawal subtype being used
        const currentSubtype = getWithdrawSubtype(
          this.props.settingsConfig?.bank,
          selectedAccount,
          this.props.withdrawSubtypeConfig,
          isCrypto,
          isBankWithdraw,
          this.state.selectedZone
        );

        // Map subtype back to zone
        if (currentSubtype === 'withdraw_ach') displayZone = 'ACH';
        else if (currentSubtype === 'withdraw_wire') displayZone = 'WIRE';
        else if (currentSubtype === 'withdraw_sepa') displayZone = 'SEPA';
        else if (currentSubtype === 'withdraw_spei') displayZone = 'SPEI';

        console.log('🔍 Fallback Zone Detection:', {
          currentSubtype,
          determinedZone: displayZone
        });
      }

      console.log('🔍 Final Payment Method Decision:', {
        displayZone,
        willShowPaymentMethod: !!displayZone
      });

      if (displayZone) {
        const zoneInfo = getZoneDisplayInfo(
          displayZone,
          this.props.settingsConfig?.bank
        );
        console.log('🔍 Adding Payment Method to Details:', {
          zone: displayZone,
          zoneInfo,
          paymentMethodValue: zoneInfo.name
        });

        itemsExtra.push({
          id: 'payment_method',
          labelId: 'payment_method',
          value: zoneInfo.name,
        });
      }
    }

    console.log('🔍 Final itemsExtra array:', itemsExtra);

    const { totalString, fees, totalConvString } = _useFeeWithConversion(
      amountValue,
      tierFees,
      currency,
      getWithdrawSubtype(
        this.props.settingsConfig?.bank, 
        selectedAccount, 
        this.props.withdrawSubtypeConfig, 
        isCrypto, 
        isBankWithdraw
      ),
      convRate,
      rates.displayCurrency,
      accountFees,
      groupFees,
    );
    if (fees.length > 0) {
      fees.forEach(fee => {
        // Determine the display label for this fee
        let feeLabel = 'Withdrawal Fee';
        if (fee.name) {
          // Capitalize and format fee name nicely
          feeLabel = fee.name.split('_').map(word => {
            // Special case for acronyms
            if (word.toLowerCase() === 'sepa') {
              return 'SEPA';
            }
            if (word.toLowerCase() === 'spei') {
              return 'SPEI';
            }
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
          }).join(' ');
        }
        
        itemsExtra.push({
          id: 'fee',
          label: feeLabel,  // Use label instead of labelId
          value: fee.feeString,
          value2: fee.feeConvString,
          horizontal: true,
        });
      });
      itemsExtra.push({
        id: 'total_amount',
        label: 'Total Transaction Amount',  // Use label instead of labelId
        value: totalString,
        value2: totalConvString,
        horizontal: true,
        bold: true,
      });
    }

    let groupItemsExtra = [
      {
        id: 1,
        labelId: 'account_details',
        items: [
          {
            id: 'from_account',
            labelId: 'from_account',
            value: currency.account_label || currency.account_name,
          },
        ],
      },
      {
        id: 2,
        labelId: 'bank_details',
        items: [],
      },
    ];

    if (isCrypto && !isBankWithdraw) {
      groupItemsExtra[0].items.push({
        id: 'account',
        labelId: 'address',
        value: account?.address,
      });

      if (account?.crypto_type === 'stellar') {
        groupItemsExtra[0].items.push({
          labelId: 'memo',
          value: account?.metadata?.memo ?? 'Warning - no memo!',
          horizontal: true,
        });
      }
    } else {
      // Apply bank field configuration for success screen too
      const globalHideFields = settingsConfig?.bank?.hideFields || [];
      const actionHideFields = actionsConfig?.withdraw?.config?.hideBankFields || [];
      const hideFields = Array.from(new Set([...globalHideFields, ...actionHideFields]));
      
      const {
        name,
        type,
        number,
        bank_name,
        bank_code,
        branch_code,
        swift,
        iban,
        routing_number,
        bic,
        owner = {},
      } = account ?? {};

      // Essential bank details for success screen - following fintech best practices
      
      // Bank name - core identification
      if (bank_name && !hideFields.includes('bank_name')) {
        groupItemsExtra[1].items.push({
          id: 'bank_name',
          labelId: 'bank_name',
          value: bank_name,
          horizontal: true,
        });
      }
      
      // Account holder name - for user verification in success screen
      if (owner && !hideFields.includes('owner_name')) {
        let ownerName = '';
        if (owner.full_name) {
          ownerName = owner.full_name;
        } else if (owner.first_name || owner.last_name) {
          ownerName = `${owner.first_name || ''} ${owner.last_name || ''}`.trim();
        } else if (owner.company_name) {
          ownerName = owner.company_name;
        }
        
        if (ownerName) {
          groupItemsExtra[1].items.push({
            id: 'owner_name',
            labelId: 'account_holder',
            value: ownerName,
            horizontal: true,
          });
        }
      }
      
      // Account number with sensitive flag for revealable masking
      if (number && !hideFields.includes('number')) {
        groupItemsExtra[1].items.push({
          id: 'number',
          labelId: 'account_number',
          value: number,
          horizontal: true,
          sensitive: true, // Flag for SuccessPage to apply SensitiveText
          showLastDigits: 4, // Show last 4 digits
        });
      }
      
      // Transaction reference number (routing/IBAN) - minimal essential info only
      if (routing_number && !hideFields.includes('routing_number')) {
        groupItemsExtra[1].items.push({
          id: 'routing_number',
          labelId: 'routing_number',
          value: routing_number,
          horizontal: true,
        });
      }
      
      if (iban && !hideFields.includes('iban')) {
        groupItemsExtra[1].items.push({
          id: 'iban',
          labelId: 'iban',
          value: iban,
          horizontal: true,
          sensitive: true, // Flag for SuccessPage to apply SensitiveText
          showLastDigits: 4, // Show last 4 digits
        });
      }
    }

    if (success) {
      return (
        <SuccessPage
          pageStyle={{ marginTop: 32 }}
          fromAccount={currency.account_label || currency.account_name}
          handleButtonPress={this.handleButtonPress}
          formikProps={formikProps}
          items={items}
          itemsExtra={itemsExtra}
          groupItemsExtra={groupItemsExtra}
          performedDate={
            result?.created
              ? moment(result.created).format('h.mm A, D MMMM YYYY')
              : null
          }
        />
      );
    } else {
      return (
        <FailedPage
          pageStyle={{ marginTop: 32 }}
          failedMessageId="withdraw_failed"
          result={result}
          handleButtonPress={this.handleButtonPress}
          formikProps={formikProps}
          performedDate={moment().format('h.mm A, D MMMM YYYY')}
        />
      );
    }
  }

  onBackToAccountSelection = () => {
    this.setState({ formState: 'accountSelection', editingAccount: null });
  };

  resetFormState = () => {
    this.setState({ formState: '', editingAccount: null });
  };

  handleAccountAdded = (newAccount) => {
    // Mark the newly added account to be auto-selected when bank accounts refresh
    if (newAccount && newAccount.id) {
      this.setState({ newlyAddedAccountId: newAccount.id });
    }
  };

  renderEdit = (isCrypto, editing) => {
    const { currency, services, currencies, fetchData } = this.props;
    const { editingAccount, withdrawCurrency, cryptoBankWithdrawAdd } = this.state;
    
    // Get the withdraw action configuration
    const { withdraw: withdrawConfig } = this.props.actionsConfig || {};
    const { config } = withdrawConfig || {};
    
    // Use the _accountType marker we added when fetching accounts
    const isBankAccount = editingAccount?._accountType === 'bank';
    
    // If editing a bank account, ensure cryptoBankWithdrawAdd is true
    const updatedCryptoBankWithdrawAdd = editing && isBankAccount ? true : cryptoBankWithdrawAdd;
    
    // IMPORTANT: Do NOT modify the original settingsConfig at all
    // Just pass it through as is
    const componentProps = {
      currency,
      services,
      currencies,
      fetchData,
      isCrypto,
      editing,
      selectedAccount: editingAccount,
      withdrawCurrency,
      cryptoBankWithdrawAdd: updatedCryptoBankWithdrawAdd,
      onBackToAccountSelection: this.onBackToAccountSelection,
      resetFormState: this.resetFormState,
      onAccountAdded: this.handleAccountAdded, // Add handler for new accounts
      // Pass the original settingsConfig without modification
      settingsConfig: this.props.settingsConfig,
      actionsConfig: this.props.actionsConfig,
    };
    
    return <AddWithdrawAccount {...componentProps} />;
  };

  handleAccountSave = type => {
    this.props.fetchData(!type ? 'bankAccounts' : 'cryptoAccounts');
    this.setState({ formState: '' }, () => {
      // Check for pending accounts after state change
      this.checkForPendingAccounts();
    });
  };

  validate(values, schema) {
    let result = {};
    try {
      result = schema.validateSync(values);
    } catch (e) {
      result = e;
    }
    return result;
  }

  validation(values, initial, isCrypto) {
    try {
      const {
        rates,
        currency,
        tier,
        tierLimits,
        tierFees,
        accountLimits,
        accountFees,
        groupFees,
        settingsConfig,
        actionsConfig,
      } = this.props;

      const {
        withdrawCurrency,
        selectedAccount,
        hasTrustline,
        allowCryptoBankWithdraw,
      } = this.state;
      const { display, amount } = values;
      const requireVerified = actionsConfig?.withdraw?.config?.requireVerifiedBankAccountForWithdraw ?? false;
      const bankConfig = settingsConfig?.bank || {};
      
      // Check if this is a bank withdrawal for a crypto currency
      const isBankWithdraw = allowCryptoBankWithdraw && selectedAccount?.bank_name;
      
      // Skip trustline check for bank withdrawals
      if (
        currency.crypto?.blockchain === 'steller' &&
        currency?.currency?.code !== 'XLM' &&
        currency?.currency?.code !== 'TXLM' &&
        !hasTrustline &&
        !isBankWithdraw
      ) {
        return {
          account: 'Destination account does not have the required trustline',
        };
      }

      // Check if the selected account is verified, only if required by config
      if (
        requireVerified &&
        selectedAccount?.bank_name &&
        selectedAccount?.status !== 'verified' &&
        !requiresManualWithdrawal(bankConfig, selectedAccount)
      ) {
        return {
          account: 'Only verified bank accounts can be used for withdrawals',
        };
      }

      if (!amount) {
        return { amount: 'Amount is required' };
      }

      if (amount <= 0) {
        return { amount: 'Amount must be greater than 0' };
      }

      let amountValue = amount;
      const { hasConversion } = rates;
      if (hasConversion && display) {
        const convRate = calculateRate(
          currency?.currency?.code,
          rates.displayCurrency.code,
          rates.rates,
        );
        amountValue = amount / convRate;
      }

      // Use the correct withdrawal type based on the account type and bank config
      const withdrawType = getWithdrawSubtype(
        this.props.settingsConfig?.bank, 
        selectedAccount, 
        this.props.withdrawSubtypeConfig, 
        isCrypto, 
        isBankWithdraw
      );
      
      const valid = _useLimitValidation(
        amount,
        tierLimits,
        currency,
        withdrawType,
        accountLimits,
      );
      
      if (valid) {
        return valid;
      }

      // check fees -- This is only applicable if no covert!
      let feeAmount = 0.0;
      let totalAmount = amountValue;
      let feeCurrency = hasConversion ? currency.currency : withdrawCurrency;
      ({ feeAmount, totalAmount } = _useFee(
        amountValue,
        tierFees,
        currency,
        accountFees,
        groupFees,
        withdrawType,
      ));

      const availableAmount = currency.available_balance;
      if (totalAmount > availableAmount) {
        return {
          amount:
            'Available balance exceeded: ' +
            formatAmountString(availableAmount, currency.currency, true) +
            (feeAmount
              ? ' (fee: ' +
                formatAmountString(feeAmount, feeCurrency, true) +
                ')'
              : ''),
        };
      }

      if (initial) {
        return true;
      }
      return {};
    } catch (e) {}
  }

  renderZoneSelection(props) {
    const availableZones = this.getAvailableZones();
    const { selectedZone } = this.state;

    return (
      <React.Fragment>
        <PageTitle
          titleId="withdraw_method_selection"
          back={true}
          handleBack={() => this.setState({ formState: '' })}
        />
        <PageContent>
          <View pv={2}>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              padding: '0 16px',
            }}>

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
                Choose how you'd like to withdraw your funds
              </Text>

              <TextField
                style={{
                  width: '100%',
                  maxWidth: 400,
                  margin: '0 auto',
                }}
                InputProps={{
                  style: {
                    boxShadow: 'none'
                  }
                }}
                select
                label="Payment Method"
                value={selectedZone || ''}
                onChange={(e) => this.handleZoneSelect(e.target.value)}
                variant="outlined"
                margin="dense"
              >
                {availableZones.map((zone) => {
                  const zoneInfo = getZoneDisplayInfo(
                    zone,
                    this.props.settingsConfig?.bank
                  );
                  return (
                    <MenuItem key={zone} value={zone}>
                      <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        width: '100%'
                      }}>
                        <Text style={{
                          fontWeight: 500,
                          fontSize: '14px'
                        }}>
                          {zoneInfo.name}
                        </Text>
                        <Text
                          variant="body2"
                          color="textSecondary"
                          style={{
                            fontSize: '12px',
                            marginTop: 2
                          }}
                        >
                          {zoneInfo.description}
                        </Text>
                      </div>
                    </MenuItem>
                  );
                })}
              </TextField>
            </div>
          </View>
        </PageContent>
        <PageButtons
          layout={'vertical'}
          items={[
            {
              id: 'next',
              label: 'Next',
              type: 'button',
              size: 'large',
              disabled: !selectedZone,
              onPress: () => this.handleButtonPress(props, 'confirm'),
            },
          ]}
        />
      </React.Fragment>
    );
  }

  render() {
    const { currency, crypto } = this.props;
    const { formState, withdrawCurrency, selectedAccount, allowCryptoBankWithdraw } = this.state;

    const formInitialValues = {
      amount: '',
      id: '',
      account: {},
      currency,
      display: false,
    };

    const isStellar = checkIfStellar(currency);
    const isCrypto = isStellar ? 'XLM' : currency.crypto?.code;
    
    // Check if this is a bank withdrawal for a crypto currency
    const isBankWithdraw = allowCryptoBankWithdraw && selectedAccount?.bank_name;

    return (
      <>
        <Formik
          ref={ref => (this.withdrawForm = ref)}
          initialValues={formInitialValues}
          enableReinitialize
          validate={values => {
            const valid = this.validation(values, formInitialValues, isCrypto);
            return valid;
          }}>
          {props => (
            <React.Fragment>
              {formState === 'result' ? (
                this.renderResult(props)
              ) : formState === 'accountSelection' ? (
                this.renderAccountSelection(props, isCrypto)
              ) : formState === 'confirm' ? (
                this.renderConfirm(props, isCrypto)
              ) : formState === 'zoneSelection' ? (
                this.renderZoneSelection(props)
              ) : formState === 'edit' || formState === 'add' ? (
                this.renderEdit(isCrypto, formState === 'edit')
              ) : formState === 'help' ? (
                <WithdrawHelp onBack={() => this.setState({ formState: '' })} />
              ) : (
                this.renderWithdraw(props, isCrypto)
              )}
            </React.Fragment>
          )}
        </Formik>
      </>
    );
  }
}

function WithdrawHelp(props) {
  const [sectionId, setSectionId] = useState('');
  function handleBack() {
    if (sectionId) setSectionId('');
    else props.onBack();
  }
  return (
    <>
      <PageTitle
        titleId="having_trouble_"
        titleVariant="h6"
        back
        handleBack={handleBack}
      />
      <PageContent>
        <HelpCenterPage
          params={{ tab: 'withdrawing_money' }}
          sectionId={sectionId}
          setSectionId={setSectionId}
        />
      </PageContent>
      {/* <HelpTabView dataList={helpData} /> */}
    </>
  );
}

function WithdrawWrapper(props) {
  const { colors } = useTheme();
  const currencyCode = props.currency?.currency?.code;
  const withdrawSubtypeConfig = useWithdrawSubtypeConfig(null, currencyCode);
  
  // Get company currencies to access full metadata including native_context for exchange rates
  const { data: companyCurrencies, isLoading: companyCurrenciesLoading } = useQuery(
    ['company-currencies', props.settingsConfig?.company],
    getCompanyCurrencies,
    {
      staleTime: 10 * 60 * 1000, // 10 minutes
      cacheTime: 30 * 60 * 1000, // 30 minutes
      enabled: Boolean(props.settingsConfig?.company), // Only run when we have a company
    }
  );

  return <WithdrawForm 
    {...props} 
    colors={colors} 
    withdrawSubtypeConfig={withdrawSubtypeConfig}
    companyCurrencies={companyCurrencies}
    companyCurrenciesLoading={companyCurrenciesLoading}
  />;
}

export default withStyles(styles)(WithdrawWrapper);
