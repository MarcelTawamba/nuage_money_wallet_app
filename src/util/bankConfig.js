import { getNames, getCode } from 'country-list';
import { orderBy } from 'lodash';

// Default V1 configuration fallback
const DEFAULT_V1_CONFIG = {
  version: 1,
  fields: ['name', 'number', 'type', 'routing_number', 'owner_full_name'],
  hideFields: []
};

/**
 * Check if the bank configuration is version 2
 * @param {Object} bankConfig - The bank configuration object
 * @returns {boolean} True if configuration is version 2
 */
export function isV2Config(bankConfig) {
  return bankConfig && bankConfig.version === 2;
}

/**
 * Check if the bank configuration is version 1 (no version field means v1)
 * @param {Object} bankConfig - The bank configuration object
 * @returns {boolean} True if configuration is version 1
 */
export function isV1Config(bankConfig) {
  return bankConfig && (bankConfig.version === undefined || bankConfig.version === 1);
}

/**
 * Get which zones a country belongs to
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @returns {Array} Array of zone names
 */
function getCountryZones(bankConfig, country) {
  const zones = [];
  if (!bankConfig.bankingZones) return zones;

  for (const [zone, countries] of Object.entries(bankConfig.bankingZones)) {
    if (countries.includes(country) || countries.includes("*")) {
      zones.push(zone);
    }
  }
  return zones;
}

/**
 * Get zone default currencies with action override support
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} zone - The zone name (e.g., 'ACH', 'SEPA')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array|null} Array of currency codes or null if zone accepts any currency
 */
function getZoneDefaultCurrencies(bankConfig, zone, action = null) {
  // Check action-specific override first
  if (action && bankConfig.actionOverrides?.[action]?.zoneDefaultCurrencies?.[zone] !== undefined) {
    return bankConfig.actionOverrides[action].zoneDefaultCurrencies[zone];
  }

  // Fall back to root-level configuration
  return bankConfig.zoneDefaultCurrencies?.[zone];
}

/**
 * Get the supported countries for a given app currency based on bank configuration
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} appCurrency - The app currency code (e.g., 'USDC_SOL', 'EURC_SOL_BRIDGE')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array} Array of country objects with {label, code} format
 */
export function getSupportedCountries(bankConfig, appCurrency, action = null) {
  if (!isV2Config(bankConfig) || !appCurrency) {
    return [];
  }

  // Get currency support with action overrides
  let support = bankConfig.currencySupport?.[appCurrency];
  
  // Apply action overrides if specified
  if (action && bankConfig.actionOverrides?.[action]?.currencySupport?.[appCurrency]) {
    support = bankConfig.actionOverrides[action].currencySupport[appCurrency];
  }
  
  if (!support) return [];
  
  const countries = new Set();
  
  // Add all countries from specified zones
  support.zones?.forEach(zoneName => {
    const zoneCountries = bankConfig.bankingZones?.[zoneName] || [];
    zoneCountries.forEach(country => {
      if (country !== "*") {
        countries.add(country);
      }
    });
  });
  
  // Add additional countries
  support.additionalCountries?.forEach(country => {
    countries.add(country);
  });

  // Convert country codes to full country data
  const allCountries = getNames().map(name => ({
    label: name,
    code: getCode(name)
  }));

  const filteredCountries = allCountries.filter(country => 
    countries.has(country.code)
  );

  return orderBy(filteredCountries, 'label');
}

/**
 * Get the available bank currencies for a country
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array} Array of currency codes
 */
export function getSupportedCurrencies(bankConfig, country, action = null) {
  if (!isV2Config(bankConfig) || !country) {
    return [];
  }

  // Check country-specific currencies
  if (bankConfig.countryBankCurrencies?.[country]) {
    return bankConfig.countryBankCurrencies[country];
  }

  // Get zone defaults for this country (with action override support)
  const zones = getCountryZones(bankConfig, country);
  for (const zone of zones) {
    const defaults = getZoneDefaultCurrencies(bankConfig, zone, action);
    if (defaults && defaults.length > 0) {
      return defaults;
    }
  }

  return [];
}

/**
 * Determine which payment zone to use for country + currency
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @param {string} bankCurrency - The bank currency code (e.g., 'USD', 'EUR')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {string|null} The zone name or null
 */
function getPaymentZone(bankConfig, country, bankCurrency, action = null) {
  // Check explicit country + currency mapping
  if (bankConfig.countryPaymentMethods?.[country]?.[bankCurrency]) {
    return bankConfig.countryPaymentMethods[country][bankCurrency];
  }

  // Fall back to zone that supports this country
  const zones = getCountryZones(bankConfig, country);

  // Find zone that handles this currency (with action override support)
  for (const zone of zones) {
    const defaultCurrencies = getZoneDefaultCurrencies(bankConfig, zone, action);
    if (defaultCurrencies === null || // Zone accepts any currency
        (defaultCurrencies && defaultCurrencies.includes(bankCurrency))) {
      return zone;
    }
  }

  return zones[0] || null; // Default to first zone
}

/**
 * Get the required fields for a country and currency combination
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @param {string} bankCurrency - The bank currency code (e.g., 'USD', 'EUR')
 * @returns {Array} Array of field names required for this combination
 */
export function getRequiredFields(bankConfig, country, bankCurrency) {
  if (!isV2Config(bankConfig)) {
    // Fallback to V1 behavior
    return bankConfig?.fields || DEFAULT_V1_CONFIG.fields;
  }

  if (!country || !bankCurrency) {
    return [];
  }

  const zone = getPaymentZone(bankConfig, country, bankCurrency);
  return bankConfig.zoneTemplates?.[zone] || [];
}

/**
 * Check if a country and currency combination is supported
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @param {string} bankCurrency - The bank currency code (e.g., 'USD', 'EUR')
 * @returns {boolean} True if the combination is supported
 */
export function isCountryCurrencySupported(bankConfig, country, bankCurrency) {
  if (!isV2Config(bankConfig)) {
    return true; // V1 behavior - assume all combinations are supported
  }

  if (!country || !bankCurrency) {
    return false;
  }

  const zone = getPaymentZone(bankConfig, country, bankCurrency);
  return zone !== null;
}

/**
 * Get the default currency for a country
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {string|null} The default currency code or null if multiple currencies are supported
 */
export function getDefaultCurrency(bankConfig, country, action = null) {
  const currencies = getSupportedCurrencies(bankConfig, country, action);
  return currencies.length > 0 ? currencies[0] : null;
}

/**
 * Get the bank currency for a given app currency
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} appCurrency - The app currency code (e.g., 'USDC_SOL', 'EURC_SOL_BRIDGE')
 * @returns {string} The corresponding bank currency (e.g., 'USD', 'EUR')
 */
export function getBankCurrency(bankConfig, appCurrency) {
  if (!isV2Config(bankConfig) || !appCurrency) {
    return appCurrency; // Fallback to same currency
  }

  // Map common app currencies to bank currencies
  // This is a simple mapping - could be enhanced with config
  if (appCurrency.includes('USDC') || appCurrency.includes('USD')) {
    return 'USD';
  }
  if (appCurrency.includes('EURC') || appCurrency.includes('EUR')) {
    return 'EUR';
  }
  if (appCurrency.includes('GBPC') || appCurrency.includes('GBP')) {
    return 'GBP';
  }
  
  return appCurrency; // Fallback to same currency
}

/**
 * Get all currencies that are supported across all countries
 * @param {Object} bankConfig - The bank configuration object
 * @returns {Array} Array of currency codes
 */
export function getAllSupportedCurrencies(bankConfig) {
  if (!isV2Config(bankConfig)) {
    return [];
  }

  const allCurrencies = new Set();

  // From countryBankCurrencies
  if (bankConfig.countryBankCurrencies) {
    Object.values(bankConfig.countryBankCurrencies).forEach(currencies => {
      currencies.forEach(currency => allCurrencies.add(currency));
    });
  }

  // From zoneDefaultCurrencies
  if (bankConfig.zoneDefaultCurrencies) {
    Object.values(bankConfig.zoneDefaultCurrencies).forEach(currencies => {
      if (currencies && currencies !== null) {
        currencies.forEach(currency => allCurrencies.add(currency));
      }
    });
  }

  return Array.from(allCurrencies).sort();
}

/**
 * Check if bank currency selector should be shown for a country
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {boolean} True if selector should be shown
 */
export function shouldShowBankCurrencySelector(bankConfig, country, action = null) {
  const currencies = getSupportedCurrencies(bankConfig, country, action);
  return currencies.length > 1;
}

/**
 * Get all app currencies that are supported by the bank configuration
 * @param {Object} bankConfig - The bank configuration object
 * @returns {Array} Array of supported app currency codes (e.g., ['USDC_SOL', 'EURC_SOL_BRIDGE'])
 */
export function getSupportedAppCurrencies(bankConfig) {
  if (!isV2Config(bankConfig)) {
    return []; // V1 doesn't filter currencies
  }

  return Object.keys(bankConfig.currencySupport || {});
}

/**
 * Get app currencies that support a specific country
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'NL')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array} Array of app currency codes that support this country
 */
export function getSupportedAppCurrenciesForCountry(bankConfig, country, action = null) {
  if (!isV2Config(bankConfig) || !country) {
    return [];
  }

  const supportedCurrencies = [];
  
  // Get the appropriate currency support config
  const currencySupport = action && bankConfig.actionOverrides?.[action]?.currencySupport 
    ? { ...bankConfig.currencySupport, ...bankConfig.actionOverrides[action].currencySupport }
    : bankConfig.currencySupport || {};
  
  // Check each app currency to see if it supports this country
  Object.entries(currencySupport).forEach(([appCurrency, support]) => {
    // Check if any of the zones include this country
    const supportsCountry = support.zones?.some(zoneName => {
      const zoneCountries = bankConfig.bankingZones?.[zoneName] || [];
      return zoneCountries.includes(country) || zoneCountries.includes("*");
    });
    
    // Check if country is in additionalCountries
    const inAdditionalCountries = support.additionalCountries?.includes(country);
    
    if (supportsCountry || inAdditionalCountries) {
      supportedCurrencies.push(appCurrency);
    }
  });
  
  return supportedCurrencies;
}

/**
 * Get available bank currencies for a specific country with action support
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'NL')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array} Array of bank currency codes (e.g., ['USD', 'EUR'])
 */
export function getAvailableBankCurrenciesForCountry(bankConfig, country, action = null) {
  if (!isV2Config(bankConfig) || !country) {
    return [];
  }

  const currencies = new Set();

  // Get zones that this country belongs to
  const countryZones = getCountryZones(bankConfig, country);

  // Check action overrides first
  if (action && bankConfig.actionOverrides?.[action]) {
    // Check if there are zone-specific overrides for this action
    const actionOverride = bankConfig.actionOverrides[action];

    // For each app currency in the action override
    if (actionOverride.currencySupport) {
      Object.values(actionOverride.currencySupport).forEach(support => {
        // Check if any of the supported zones include this country
        support.zones?.forEach(zoneName => {
          if (countryZones.includes(zoneName)) {
            // Add currencies from this zone (with action override support)
            const zoneCurrencies = getZoneDefaultCurrencies(bankConfig, zoneName, action) || [];
            zoneCurrencies.forEach(currency => currencies.add(currency));
          }
        });
      });
    }
  }

  // If no currencies found from action overrides, use default zone currencies
  if (currencies.size === 0) {
    countryZones.forEach(zone => {
      const zoneCurrencies = getZoneDefaultCurrencies(bankConfig, zone, action) || [];
      zoneCurrencies.forEach(currency => currencies.add(currency));
    });
  }

  return Array.from(currencies);
}

/**
 * Get available source currencies (bank currencies) for an app currency with action support
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} appCurrency - The app currency code (e.g., 'USDC_SOL', 'EURC_SOL_BRIDGE')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array} Array of source currency codes (e.g., ['USD', 'EUR', 'MXN'])
 */
export function getAvailableSourceCurrencies(bankConfig, appCurrency, action = null) {
  if (!isV2Config(bankConfig) || !appCurrency) {
    return [];
  }

  // Get currency support with action overrides
  let support = bankConfig.currencySupport?.[appCurrency];

  // Apply action overrides if specified
  if (action && bankConfig.actionOverrides?.[action]?.currencySupport?.[appCurrency]) {
    support = bankConfig.actionOverrides[action].currencySupport[appCurrency];
  }

  if (!support || !support.zones) {
    return [];
  }

  const availableCurrencies = [];

  // Get currencies from each supported zone (with action override support)
  support.zones.forEach(zone => {
    const zoneCurrencies = getZoneDefaultCurrencies(bankConfig, zone, action) || [];
    availableCurrencies.push(...zoneCurrencies);
  });

  // Remove duplicates and return
  return [...new Set(availableCurrencies)];
}

/**
 * Get number of supported zones for an app currency with action support
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} appCurrency - The app currency code (e.g., 'USDC_SOL', 'EURC_SOL_BRIDGE')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {number} Number of supported zones
 */
export function getSupportedZonesCount(bankConfig, appCurrency, action = null) {
  if (!isV2Config(bankConfig) || !appCurrency) {
    return 0;
  }

  // Get currency support with action overrides
  let support = bankConfig.currencySupport?.[appCurrency];
  
  // Apply action overrides if specified
  if (action && bankConfig.actionOverrides?.[action]?.currencySupport?.[appCurrency]) {
    support = bankConfig.actionOverrides[action].currencySupport[appCurrency];
  }
  
  if (!support || !support.zones) {
    return 0;
  }

  return support.zones.length;
}

/**
 * Get the fee subtypes for a zone and action
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} zone - The zone name (e.g., 'ACH', 'SEPA', 'SPEI')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array} Array of fee subtypes (e.g., ['withdraw_ach'])
 */
export function getZoneFeeSubtypes(bankConfig, zone, action) {
  if (!isV2Config(bankConfig) || !zone || !action) {
    return [];
  }

  // Check if zoneSubtypes exists and has the action and zone
  if (bankConfig.zoneSubtypes?.[action]?.[zone]) {
    return bankConfig.zoneSubtypes[action][zone];
  }

  // Fallback to default subtypes based on zone and action
  if (action === 'withdraw') {
    switch (zone) {
      case 'ACH':
        return ['withdraw_ach'];
      case 'WIRE':
        return ['withdraw_wire'];
      case 'SEPA':
        return ['withdraw_sepa'];
      case 'SPEI':
        return ['withdraw_spei'];
      case 'BEAC':
        return ['withdraw_beac'];
      default:
        return ['withdraw_bank'];
    }
  } else if (action === 'deposit') {
    switch (zone) {
      case 'ACH':
        return ['deposit_ach_push'];
      case 'WIRE':
        return ['deposit_wire'];
      case 'SWIFT':
        return ['receive_deposit_manual'];
      case 'SEPA':
        return ['deposit_sepa'];
      case 'SPEI':
        return ['deposit_spei'];
      case 'BEAC':
        return ['deposit_beac', 'receive_deposit_beac'];
      default:
        return ['deposit_bank'];
    }
  }

  return [];
}

/**
 * Get available zones for a country and currency combination
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} country - The country code (e.g., 'US', 'GB')
 * @param {string} bankCurrency - The bank currency code (e.g., 'USD', 'EUR')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Array} Array of available zone names
 */
export function getAvailableZonesForCountry(bankConfig, country, bankCurrency, action = null) {
  if (!isV2Config(bankConfig) || !country || !bankCurrency) {
    return [];
  }

  const availableZones = [];

  // Check each banking zone to see if it includes this country
  if (bankConfig.bankingZones) {
    for (const [zone, countries] of Object.entries(bankConfig.bankingZones)) {
      if (countries.includes(country) || countries.includes("*")) {
        // Check if this zone supports the bank currency (with action override support)
        const zoneCurrencies = getZoneDefaultCurrencies(bankConfig, zone, action);
        if (zoneCurrencies === null || // Zone accepts any currency
            (zoneCurrencies && zoneCurrencies.includes(bankCurrency))) {
          availableZones.push(zone);
        }
      }
    }
  }

  return availableZones;
}

/**
 * Check if zone selection should be shown for a bank account
 * @param {Object} bankConfig - The bank configuration object
 * @param {Object} bankAccount - The bank account object
 * @returns {boolean} True if multiple zones are available
 */
export function shouldShowZoneSelector(bankConfig, bankAccount) {
  if (!bankAccount) return false;

  const country = bankAccount.branch_address?.country || bankAccount.country;
  const bankCurrency = bankAccount.bank_currency || bankAccount.currency;

  const availableZones = getAvailableZonesForCountry(bankConfig, country, bankCurrency);
  return availableZones.length > 1;
}

/**
 * Check if a source currency has SWIFT zone enabled alongside other local zones
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} appCurrency - The app currency code (e.g., 'USDC_SOL')
 * @param {string} sourceCurrency - The source/bank currency code (e.g., 'USD')
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {Object} Object with { hasSwift: boolean, hasLocal: boolean, swiftZone: string|null, localZones: Array }
 */
export function checkSwiftAndLocalSupport(bankConfig, appCurrency, sourceCurrency, action = 'deposit') {
  if (!isV2Config(bankConfig) || !appCurrency || !sourceCurrency) {
    return { hasSwift: false, hasLocal: false, swiftZone: null, localZones: [] };
  }

  // Get currency support with action overrides
  let support = bankConfig.currencySupport?.[appCurrency];

  // Apply action overrides if specified
  if (action && bankConfig.actionOverrides?.[action]?.currencySupport?.[appCurrency]) {
    support = bankConfig.actionOverrides[action].currencySupport[appCurrency];
  }

  if (!support || !support.zones) {
    return { hasSwift: false, hasLocal: false, swiftZone: null, localZones: [] };
  }

  const upperSourceCurrency = sourceCurrency.toUpperCase();
  let swiftZone = null;
  const localZones = [];

  // Check each zone to see if it supports this source currency
  support.zones.forEach(zone => {
    const zoneCurrencies = bankConfig.zoneDefaultCurrencies?.[zone] || [];

    // If this zone supports the source currency
    if (zoneCurrencies.includes(upperSourceCurrency)) {
      // Check if it's a SWIFT zone (international payments only)
      if (zone.toUpperCase() === 'SWIFT') {
        swiftZone = zone;
      } else {
        localZones.push(zone);
      }
    }
  });

  return {
    hasSwift: swiftZone !== null,
    hasLocal: localZones.length > 0,
    swiftZone: swiftZone,
    localZones: localZones,
  };
}

/**
 * Get the appropriate zone based on payment type (international vs local)
 * @param {Object} bankConfig - The bank configuration object
 * @param {string} appCurrency - The app currency code
 * @param {string} sourceCurrency - The source/bank currency code
 * @param {boolean} isInternational - Whether this is an international payment
 * @param {string} action - The action type ('deposit' or 'withdraw')
 * @returns {string|null} The zone to use for this payment type
 */
export function getZoneForPaymentType(bankConfig, appCurrency, sourceCurrency, isInternational, action = 'deposit') {
  const { hasSwift, hasLocal, swiftZone, localZones } = checkSwiftAndLocalSupport(
    bankConfig,
    appCurrency,
    sourceCurrency,
    action
  );

  if (isInternational && hasSwift) {
    return swiftZone;
  }

  if (!isInternational && hasLocal) {
    // Return the first local zone (typically ACH, SEPA, SPEI, etc.)
    return localZones[0];
  }

  // Fallback: return whatever is available
  if (swiftZone) return swiftZone;
  if (localZones.length > 0) return localZones[0];

  return null;
}

/**
 * Get zone display information
 * @param {string} zone - The zone name
 * @returns {Object} Object with name and description for the zone
 */
function getManualProcessingConfig(bankConfig) {
  if (!isV2Config(bankConfig)) {
    return null;
  }

  return (
    bankConfig?.manualProcessing ||
    bankConfig?.actionOverrides?.withdraw?.manualProcessing ||
    null
  );
}

function parsePaddingValue(value) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (typeof value === 'object') {
    const candidate =
      value?.indicativeRatePaddingBps ??
      value?.paddingBps ??
      value?.ratePaddingBps ??
      value?.bps ??
      value?.value;

    if (candidate !== undefined) {
      return parsePaddingValue(candidate);
    }
  }

  return null;
}

export function isManualProcessingZone(bankConfig, zone) {
  if (!zone) return false;

  const manualConfig = getManualProcessingConfig(bankConfig);
  if (!manualConfig) return false;

  const zonesConfig = manualConfig.zones;

  if (Array.isArray(zonesConfig)) {
    return zonesConfig.includes(zone) || zonesConfig.includes('*');
  }

  if (zonesConfig && typeof zonesConfig === 'object') {
    if (Object.prototype.hasOwnProperty.call(zonesConfig, zone)) {
      const value = zonesConfig[zone];
      return value !== false && value !== null;
    }

    if (Object.prototype.hasOwnProperty.call(zonesConfig, '*')) {
      const wildcard = zonesConfig['*'];
      return wildcard !== false && wildcard !== null;
    }
  }

  return false;
}

export function getZoneDisplayInfo(zone, bankConfig = null) {
  if (isManualProcessingZone(bankConfig, zone)) {
    const { debitSubtype } = getManualProcessingSubtypes(bankConfig);
    return {
      name: 'Bank Transfer',
      description: 'Manual bank transfer processing',
      subtype: debitSubtype
    };
  }

  switch (zone) {
    case 'ACH':
      return {
        name: 'ACH Payment',
        description: 'Standard bank payment (3-5 business days)',
        subtype: 'withdraw_ach'
      };
    case 'WIRE':
      return {
        name: 'Wire Payment',
        description: 'Same-day wire payment',
        subtype: 'withdraw_wire'
      };
    case 'SEPA':
      return {
        name: 'SEPA Payment',
        description: 'European bank payment',
        subtype: 'withdraw_sepa'
      };
    case 'SPEI':
      return {
        name: 'SPEI Payment',
        description: 'Mexican bank payment',
        subtype: 'withdraw_spei'
      };
    case 'MANUAL':
    case 'EXTERNAL':
      return {
        name: 'Bank Transfer',
        description: 'Manual bank transfer processing',
        subtype: 'withdraw_transfer'
      }
    case 'BEAC':
      return {
        name: 'BEAC Payment',
        description: 'Central African bank payment',
        subtype: 'withdraw_beac'
      };
    default:
      return {
        name: zone,
        description: 'Bank payment',
        subtype: `withdraw_${zone.toLowerCase()}`
      };
  }
}

/**
 * Check if a bank account requires manual withdrawal processing based on its country
 * @param {Object} bankConfig - The bank configuration object
 * @param {Object} bankAccount - The bank account object
 * @param {string} [selectedZone] - The selected banking zone (if user chose one explicitly)
 * @returns {boolean} True if account requires manual withdrawal processing
 */
export function requiresManualWithdrawal(bankConfig, bankAccount, selectedZone = null) {
  if (!isV2Config(bankConfig) || !bankAccount) {
    return false;
  }

  const manualConfig = getManualProcessingConfig(bankConfig);
  if (!manualConfig) {
    return false;
  }

  if (selectedZone && isManualProcessingZone(bankConfig, selectedZone)) {
    return true;
  }

  const country = bankAccount.branch_address?.country || bankAccount.country;
  const bankCurrency = bankAccount.bank_currency || bankAccount.currency;
  const availableZones = getAvailableZonesForCountry(bankConfig, country, bankCurrency);
  return availableZones.some(zone => isManualProcessingZone(bankConfig, zone));
}

export function getManualProcessingSubtypes(bankConfig) {
  const manualConfig = getManualProcessingConfig(bankConfig);
  if (!manualConfig) {
    return { debitSubtype: 'withdraw_transfer', creditSubtype: 'deposit_transfer' };
  }

  return {
    debitSubtype: manualConfig.debitSubtype || 'withdraw_transfer',
    creditSubtype: manualConfig.creditSubtype || 'deposit_transfer'
  };
}

export function isManualProcessingSubtype(bankConfig, subtype) {
  if (!subtype) return false;

  const { debitSubtype, creditSubtype } = getManualProcessingSubtypes(bankConfig);
  return subtype === debitSubtype || subtype === creditSubtype;
}

export function getManualProcessingPaddingBps(bankConfig, zone = null) {
  const manualConfig = getManualProcessingConfig(bankConfig);
  if (!manualConfig) {
    return null;
  }

  const defaultPadding =
    parsePaddingValue(manualConfig.defaultPaddingBps) ??
    parsePaddingValue(manualConfig.indicativeRatePaddingBps) ??
    parsePaddingValue(manualConfig.paddingBps);

  const zonesConfig = manualConfig.zones;

  if (zonesConfig && typeof zonesConfig === 'object' && !Array.isArray(zonesConfig)) {
    if (zone && Object.prototype.hasOwnProperty.call(zonesConfig, zone)) {
      const zonePadding = parsePaddingValue(zonesConfig[zone]);
      if (zonePadding !== null) {
        return zonePadding;
      }
    }

    if (Object.prototype.hasOwnProperty.call(zonesConfig, '*')) {
      const wildcardPadding = parsePaddingValue(zonesConfig['*']);
      if (wildcardPadding !== null) {
        return wildcardPadding;
      }
    }
  }

  return defaultPadding;
}
