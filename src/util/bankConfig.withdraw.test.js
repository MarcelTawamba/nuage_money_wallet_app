// Test script for withdraw flow bank configuration logic
import {
  getSupportedCountries,
  getSupportedCurrencies,
  getDefaultCurrency,
} from './bankConfig';

// Test V2 configuration matching the example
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
  },
  manualProcessing: {
    zones: {
      EFT: {
        indicativeRatePaddingBps: 75
      }
    },
    defaultPaddingBps: 50
  }
};

console.log('=== WITHDRAW FLOW TEST ===\n');

// Test Scenario 1: User wants to withdraw USD
console.log('🔸 Scenario 1: User selects USD for withdrawal');
const usdCountries = getSupportedCountries(testV2Config, 'USD');
console.log('Countries supporting USD:', usdCountries.map(c => c.label));
console.log('Expected: Only United States should appear\n');

// Test Scenario 2: User wants to withdraw EUR
console.log('🔸 Scenario 2: User selects EUR for withdrawal');
const eurCountries = getSupportedCountries(testV2Config, 'EUR');
console.log('Countries supporting EUR:', eurCountries.map(c => c.label));
console.log('Expected: Norway, Switzerland, Iceland, Liechtenstein, United Kingdom\n');

// Test Scenario 3: User wants to withdraw USDC 
console.log('🔸 Scenario 3: User selects USDC for withdrawal');
const usdcCountries = getSupportedCountries(testV2Config, 'USDC');
console.log('Countries supporting USDC:', usdcCountries.map(c => c.label));
console.log('Expected: Only United States should appear\n');

// Test Scenario 4: User selects US for USD withdrawal
console.log('🔸 Scenario 4: User selects United States after choosing USD');
const usCurrencies = getSupportedCurrencies(testV2Config, 'US');
console.log('Currencies supported in US:', usCurrencies);
const defaultForUS = getDefaultCurrency(testV2Config, 'US');
console.log('Default currency for US:', defaultForUS);
console.log('Expected: ["USD"] and default should be "USD"\n');

// Test Scenario 5: User selects GB for EUR withdrawal
console.log('🔸 Scenario 5: User selects United Kingdom after choosing EUR');
const gbCurrencies = getSupportedCurrencies(testV2Config, 'GB');
console.log('Currencies supported in GB:', gbCurrencies);
const defaultForGB = getDefaultCurrency(testV2Config, 'GB');
console.log('Default currency for GB:', defaultForGB);
console.log('Expected: ["EUR"] and default should be "EUR"\n');

// Test Scenario 6: Edge case - Country with multiple currencies
console.log('🔸 Scenario 6: Country with multiple currencies (hypothetical)');
// Let's modify config temporarily to test
const modifiedConfig = {
  ...testV2Config,
  countryBankFields: {
    ...testV2Config.countryBankFields,
    US: { USD: 'US_DOMESTIC', EUR: 'SEPA' } // Hypothetical: US supports both
  }
};
const usMultiCurrencies = getSupportedCurrencies(modifiedConfig, 'US');
const defaultMulti = getDefaultCurrency(modifiedConfig, 'US');
console.log('US with multiple currencies:', usMultiCurrencies);
console.log('Default currency (should be null for multiple):', defaultMulti);
console.log('Expected: ["USD", "EUR"] and default should be null\n');

console.log('=== SUMMARY ===');
console.log('✅ withdraw flow should:');
console.log('1. Show only countries that support the selected withdrawal currency');
console.log('2. Auto-select currency if only one option exists for chosen country'); 
console.log('3. Keep currency field readonly if auto-selected in withdraw mode');
console.log('4. Show currency dropdown if country supports multiple currencies');
console.log('ℹ️ Manual processing: EFT withdrawals trigger manual transfer flow with padded indicative rate');

export { testV2Config };
