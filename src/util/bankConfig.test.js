// Simple test script for bank configuration utilities
import {
  getSupportedCountries,
  getSupportedCurrencies,
  getRequiredFields,
  isCountryCurrencySupported,
  getDefaultCurrency,
  isV2Config,
  isV1Config,
  getAllSupportedCurrencies,
} from './bankConfig';

// Test configuration from test-config.json
const testV2Config = {
  version: 2,
  regionTemplates: {
    US_DOMESTIC: [
      'name',
      'number',
      'routing_number',
      'type',
      'owner_full_name',
      'owner_address_line_1',
      'owner_address_city',
      'owner_address_state_province',
      'owner_address_country',
      'owner_address_postal_code'
    ],
    SEPA: [
      'name',
      'iban',
      'bic',
      'owner_full_name'
    ]
  },
  countryBankFields: {
    US: { USD: 'US_DOMESTIC' },
    NO: { EUR: 'SEPA' },
    CH: { EUR: 'SEPA' },
    IS: { EUR: 'SEPA' },
    LI: { EUR: 'SEPA' },
    GB: { EUR: 'SEPA' }
  },
  regionBankFields: {
    Europe: { EUR: 'SEPA' }
  },
  currencySupport: {
    USDC: { countries: ['US'] },
    EURC: { 
      regions: ['Europe'],
      countries: ['NO', 'CH', 'IS', 'LI', 'GB'] 
    }
  }
};

const testV1Config = {
  fields: ['name', 'number', 'routing_number', 'owner_full_name'],
  hideFields: ['swift']
};

// Test functions
console.log('=== Bank Configuration Utility Tests ===\n');

// Test version detection
console.log('Version Detection:');
console.log('isV2Config(testV2Config):', isV2Config(testV2Config));
console.log('isV1Config(testV1Config):', isV1Config(testV1Config));
console.log('isV1Config(testV2Config):', isV1Config(testV2Config));
console.log();

// Test supported countries for currencies
console.log('Supported Countries:');
console.log('US countries for USD:', getSupportedCountries(testV2Config, 'USD'));
console.log('EU countries for EUR:', getSupportedCountries(testV2Config, 'EUR'));
console.log('Countries for USDC:', getSupportedCountries(testV2Config, 'USDC'));
console.log();

// Test supported currencies for countries
console.log('Supported Currencies:');
console.log('US currencies:', getSupportedCurrencies(testV2Config, 'US'));
console.log('GB currencies:', getSupportedCurrencies(testV2Config, 'GB'));
console.log('NO currencies:', getSupportedCurrencies(testV2Config, 'NO'));
console.log();

// Test required fields
console.log('Required Fields:');
console.log('US + USD fields:', getRequiredFields(testV2Config, 'US', 'USD'));
console.log('GB + EUR fields:', getRequiredFields(testV2Config, 'GB', 'EUR'));
console.log('V1 fallback fields:', getRequiredFields(testV1Config, 'US', 'USD'));
console.log();

// Test country/currency support
console.log('Country/Currency Support:');
console.log('US + USD supported:', isCountryCurrencySupported(testV2Config, 'US', 'USD'));
console.log('US + EUR supported:', isCountryCurrencySupported(testV2Config, 'US', 'EUR'));
console.log('GB + EUR supported:', isCountryCurrencySupported(testV2Config, 'GB', 'EUR'));
console.log();

// Test default currency
console.log('Default Currency:');
console.log('Default for US:', getDefaultCurrency(testV2Config, 'US'));
console.log('Default for GB:', getDefaultCurrency(testV2Config, 'GB'));
console.log();

// Test all supported currencies
console.log('All Supported Currencies:');
console.log('V2:', getAllSupportedCurrencies(testV2Config));
console.log('V1:', getAllSupportedCurrencies(testV1Config));

export { testV2Config, testV1Config };