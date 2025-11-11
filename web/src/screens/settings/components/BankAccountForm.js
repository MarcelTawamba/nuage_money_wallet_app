import React, { useMemo, useEffect, useState } from 'react';
import * as yup from 'yup';
import { difference, isArray } from 'lodash';
import { Formik, Form } from 'formik';
import { useTranslation } from 'react-i18next';
import TextField from '@material-ui/core/TextField';
import Autocomplete from '@material-ui/lab/Autocomplete';
import { getNames, getName, getCode } from 'country-list';
import { orderBy } from 'lodash';
import Flag from 'react-world-flags';
import { getUserCountry } from 'util/geolocation';
import {
  getSupportedCountries,
  getRequiredFields,
  isV2Config,
  getBankCurrency,
  getSupportedAppCurrenciesForCountry,
  getAvailableBankCurrenciesForCountry,
} from 'util/bankConfig';
// Remove the ISO31662 import
// import ISO31662 from 'iso-3166-2';
// Import the country subdivisions data
import countrySubdivisions from 'util/countries/country-subdivisions.json';

import AccountCurrencyList from './inputs/AccountCurrencyList';
import { EMPTY_BANK_ACCOUNT } from 'config/empty';
import * as Inputs from 'config/inputs';
import {
  updateItem,
  createBankAccount,
  addBankAccountCurrency,
  deleteBankAccountCurrency,
} from '@nuage/shared/utils/rehive';
import Input from 'components/inputs/Input';
import { View } from 'components/layout/View';
import ErrorOutput from 'components/outputs/Error';
import context from 'components/app/context';
import PageButtons from 'components/layout/page/PageButtons';
import { useSelector } from 'react-redux';
import { configSettingsSelector, userAddressesSelector, userProfileSelector } from 'redux/rehive/selectors';
import useI18Language from '@nuage/shared/hooks/useI18Language';

// Custom component for owner address fields
const OwnerAddressFields = ({ formikProps, hideFields = [], explicitFields = [], showTitle = false }) => {
  const { getI18Translation } = useI18Language();
  
  // Get user data for country detection
  const userAddresses = useSelector(userAddressesSelector);
  const userProfile = useSelector(userProfileSelector);
  
  // Get user's country from their profile/address data (or CloudFlare as fallback)
  const userCountry = useMemo(() => {
    return getUserCountry(userAddresses, userProfile);
  }, [userAddresses, userProfile]);
  
  const [localFields, setLocalFields] = React.useState({
    line_1: '',
    line_2: '',
    city: '',
    state_province: '',
    country: '',
    postal_code: '',
    state_code: ''
  });
  
  // State for storing available states/provinces for the selected country
  const [stateOptions, setStateOptions] = React.useState([]);
  
  // Get ordered list of countries
  const countries = useMemo(() => {
    const countryNames = orderBy(getNames());
    return countryNames.map(country => ({
      label: country,
      code: getCode(country)
    }));
  }, []);
  
  // Initialize local state when the component mounts
  React.useEffect(() => {
    if (formikProps.values) {
      // Only use existing country value, don't default to user's country if field is hidden
      const existingCountry = formikProps.values['owner.address.country'];
      
      setLocalFields({
        line_1: formikProps.values['owner.address.line_1'] || '',
        line_2: formikProps.values['owner.address.line_2'] || '',
        city: formikProps.values['owner.address.city'] || '',
        state_province: formikProps.values['owner.address.state_province'] || '',
        country: existingCountry || '',  // Don't auto-default, only use existing value
        postal_code: formikProps.values['owner.address.postal_code'] || '',
        state_code: formikProps.values['owner.address.state_code'] || '',
      });
    }
  }, []); // Only run once on mount
  
  // Update local state when formikProps.values change
  React.useEffect(() => {
    if (formikProps.values) {
      setLocalFields(prev => ({
        ...prev,
        line_1: formikProps.values['owner.address.line_1'] ?? prev.line_1,
        line_2: formikProps.values['owner.address.line_2'] ?? prev.line_2,
        city: formikProps.values['owner.address.city'] ?? prev.city,
        state_province: formikProps.values['owner.address.state_province'] ?? prev.state_province,
        country: formikProps.values['owner.address.country'] ?? prev.country,
        postal_code: formikProps.values['owner.address.postal_code'] ?? prev.postal_code,
        state_code: formikProps.values['owner.address.state_code'] ?? prev.state_code,
      }));
    }
  }, [formikProps.values]);
  
  // Update state options when country changes
  useEffect(() => {
    if (localFields.country) {
      // Use the same country matching logic as getCountryValue()
      let countryObj = countries.find(c => c.label === localFields.country);
      
      // If not found and the field might be a country code (2 characters), convert code to name and search again
      if (!countryObj && localFields.country.length === 2) {
        try {
          const countryName = getName(localFields.country);
          if (countryName) {
            countryObj = countries.find(c => c.label === countryName);
          }
        } catch (error) {
          // Ignore error if country code is invalid
        }
      }
      
      // If still not found, try to find by code
      if (!countryObj) {
        countryObj = countries.find(c => c.code === localFields.country);
      }
      
      if (countryObj && countryObj.code) {
        try {
          // Get the country code
          const countryCode = countryObj.code;
          
          // Filter subdivisions for the selected country
          const subdivisions = countrySubdivisions.filter(
            subdivision => subdivision.country === countryCode
          );
          
          if (subdivisions && subdivisions.length > 0) {
            // Convert the subdivisions to the format we need
            const options = subdivisions.map(subdivision => {
              // Extract the state code part properly
              let stateCode = '';
              if (subdivision.code && subdivision.code.includes('-')) {
                stateCode = subdivision.code.split('-')[1];
              } else {
                stateCode = subdivision.code;
              }
              
              return {
                label: subdivision.name,
                code: stateCode // Use just the state code part (e.g., "NY" instead of "US-NY")
              };
            });
            
            setStateOptions(orderBy(options, 'label'));
          } else {
            setStateOptions([]);
          }
        } catch (error) {
          console.error('Error getting subdivisions:', error);
          setStateOptions([]);
        }
      } else {
        setStateOptions([]);
      }
    } else {
      setStateOptions([]);
    }
  }, [localFields.country, countries]);
  
  // Load initial state options when the component mounts and there's a country value
  useEffect(() => {
    if (formikProps.values && formikProps.values['owner.address.country']) {
      // Set the country in local state to trigger the state options loading
      setLocalFields(prev => ({
        ...prev,
        country: formikProps.values['owner.address.country']
      }));
    }
  }, []);
  
  // Direct change handler that only updates local state
  const handleLocalChange = (field) => (e) => {
    const value = e.target.value;    
    // Only update local state
    setLocalFields(prev => {
      const newState = {
        ...prev,
        [field]: value
      };
      return newState;
    });
  };
  
  // Handle country change
  const handleCountryChange = (_, newValue) => {
    // Update local state
    setLocalFields(prev => {
      const newState = {
        ...prev,
        country: newValue ? newValue.label : '',
        // Reset state_province when country changes
        state_province: '',
      };
      return newState;
    });
  };
  
  // Handle state/province change
  const handleStateProvinceChange = (_, newValue) => {
    // Update local state with state_province as the code
    setLocalFields(prev => {
      const newState = {
        ...prev,
        state_province: newValue ? newValue.code : '', // Store the code (e.g., "CA")
        // Don't update state_code as it's independent
      };
      return newState;
    });
  };
  
  // Blur handler that updates formik state
  const handleBlur = (field) => () => {    
    // Update formik state on blur
    const fieldName = `owner.address.${field}`;
    
    // First update the formik values
    const newValues = {
      ...formikProps.values,
      [fieldName]: localFields[field]
    };
    
    // Use setValues to update the entire form state
    formikProps.setValues(newValues);
    
    // Then mark the field as touched
    formikProps.setFieldTouched(fieldName, true, false);
  };
  
  // Handle state/province blur - updates state_province in formik
  const handleStateProvinceBlur = () => {
    // Update formik state for state_province only
    const newValues = {
      ...formikProps.values,
      'owner.address.state_province': localFields.state_province
    };
    
    // Use setValues to update the entire form state
    formikProps.setValues(newValues);
    
    // Mark the field as touched
    formikProps.setFieldTouched('owner.address.state_province', true, false);
  };
  
  // Handle country blur
  const handleCountryBlur = () => {
    // Update formik state on blur
    const fieldName = 'owner.address.country';
    
    // First update the formik values
    const newValues = {
      ...formikProps.values,
      [fieldName]: localFields.country
    };
    
    // Use setValues to update the entire form state
    formikProps.setValues(newValues);
    
    // Then mark the field as touched
    formikProps.setFieldTouched(fieldName, true, false); 
  };
  
  // Find the country object based on the country name or code
  const getCountryValue = () => {
    if (!localFields.country) return null;
    
    // First try to find by label (full country name)
    let countryMatch = countries.find(country => country.label === localFields.country);
    
    // If not found and the field might be a country code (2 characters), convert code to name and search again
    if (!countryMatch && localFields.country.length === 2) {
      try {
        const countryName = getName(localFields.country);
        if (countryName) {
          countryMatch = countries.find(country => country.label === countryName);
        }
      } catch (error) {
        // Ignore error if country code is invalid
      }
    }
    
    // If still not found, try to find by code
    if (!countryMatch) {
      countryMatch = countries.find(country => country.code === localFields.country);
    }
    
    return countryMatch || null;
  };
  
  // Find the state/province object based on the state code or name
  const getStateProvinceValue = () => {
    if (!localFields.state_province) return null;
    
    // First try to find by code (e.g., "NY")
    let stateMatch = stateOptions.find(state => state.code === localFields.state_province);
    
    // If not found, try to find by label (full state name)
    if (!stateMatch) {
      stateMatch = stateOptions.find(state => state.label === localFields.state_province);
    }
    
    // If not found and the value might be a full code (e.g., "US-NY"), try extracting the state part
    if (!stateMatch && localFields.state_province.includes('-')) {
      const statePart = localFields.state_province.split('-')[1];
      if (statePart) {
        stateMatch = stateOptions.find(state => state.code === statePart);
      }
    }
    
    return stateMatch || null;
  };
  
  // Check if a field should be hidden
  const isFieldHidden = (fieldName) => {
    // Convert the field name to the format used in the configuration
    // e.g., 'line_1' -> 'owner_address_line_1'
    const configFieldName = `owner_address_${fieldName}`;
    const fieldPath = `owner.address.${fieldName}`;
        
    // If using explicit fields, check if the field is included
    if (explicitFields.length > 0) {
      // Check if the field is in the explicitFields list (using the config format)
      const isExplicit = explicitFields.includes(configFieldName);
      
      // Check if the field is in the hideFields list (using either format)
      const isHidden = hideFields.includes(fieldPath) || 
                       hideFields.includes(configFieldName) || 
                       hideFields.includes('owner.address') || 
                       hideFields.includes('owner');      
      // If using explicit fields, the field should be hidden if it's not in the list or if it's explicitly hidden
      return !isExplicit || isHidden;
    }
    
    // Otherwise, just check if it's in hideFields
    return hideFields.includes(fieldPath) || 
           hideFields.includes(configFieldName) || 
           hideFields.includes('owner.address') || 
           hideFields.includes('owner');
  };
  
  // Get field order from configuration, but ensure country is first for functional requirements
  const getConfigFieldOrder = () => {
    if (!explicitFields.length) {
      // Fallback order if no explicit fields specified
      return [
        'country',
        'line_1', 
        'line_2',
        'city',
        'state_province', 
        'postal_code',
        'state_code'
      ];
    }
    
    // Extract owner address fields from config and respect their order
    const addressFields = explicitFields
      .filter(field => field.startsWith('owner_address_'))
      .map(field => field.replace('owner_address_', ''));
    
    // Ensure country is first (functional requirement)
    const orderedFields = [...addressFields];
    const countryIndex = orderedFields.indexOf('country');
    
    if (countryIndex > 0) {
      // Move country to first position
      orderedFields.splice(countryIndex, 1);
      orderedFields.unshift('country');
    } else if (countryIndex === -1 && orderedFields.length > 0) {
      // Add country first if not specified but other address fields exist
      orderedFields.unshift('country');
    }
    
    return orderedFields;
  };
  
  const fieldOrder = getConfigFieldOrder();

  // Helper function to check if address field is required
  const isFieldRequired = (fieldName) => {
    const configFieldName = `owner_address_${fieldName}`;
    return explicitFields.includes(configFieldName);
  };

  return (
    <View w="100%">
      {showTitle && <h3>{getI18Translation('owner_address_title')}</h3>}
      
      {fieldOrder.map((fieldName) => {
        if (isFieldHidden(fieldName)) {
          return null;
        }

        if (fieldName === 'country') {
          return (
              <Autocomplete
                key={fieldName}
                style={{ marginBottom: '8px' }}
                id="owner.address.country"
                options={countries}
                value={getCountryValue()}
                onChange={handleCountryChange}
                onBlur={handleCountryBlur}
                fullWidth
                disabled={false} // Owner country is independent of bank country
                getOptionLabel={(option) => option.label}
                renderOption={(option) => (
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <Flag
                      code={option.code}
                      style={{ marginRight: 10, width: 20, height: 15 }}
                    />
                    {option.label}
                  </div>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    margin="dense"
                    variant="outlined"
                    label={getI18Translation('owner_address_country')}
                    required={isFieldRequired('country')}
                    placeholder={getI18Translation('country_placeholder')}
                    InputProps={{
                      ...params.InputProps,
                      autoComplete: 'off',
                      startAdornment: localFields.country && getCountryValue() && (
                        <Flag
                          code={getCountryValue().code.toLowerCase()}
                          style={{
                            marginRight: 5,
                            width: 25,
                            height: 15,
                            marginLeft: 8
                          }}
                        />
                      )
                    }}
                    inputProps={{
                      ...params.inputProps,
                      autoComplete: 'off',
                      spellCheck: 'false'
                    }}
                  />
                )}
              />
          );
        }
        
        if (fieldName === 'state_province') {
          return (
              <Autocomplete
                key={fieldName}
                style={{ marginBottom: '8px' }}
                id="owner.address.state_province"
                options={stateOptions}
                value={getStateProvinceValue()}
                onChange={handleStateProvinceChange}
                onBlur={handleStateProvinceBlur}
                fullWidth
                getOptionLabel={(option) => option.label}
                disabled={!localFields.country}
                noOptionsText={!localFields.country ? getI18Translation('please_select_country_first') : getI18Translation('no_states_provinces_available')}
                renderOption={(option) => (
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    {option.label}
                  </div>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    margin="dense"
                    variant="outlined"
                    label={getI18Translation('owner_address_state_province')}
                    required={isFieldRequired('state_province')}
                    placeholder={!localFields.country ? getI18Translation('select_country_first') : getI18Translation('state_province_placeholder')}
                    InputProps={{
                      ...params.InputProps,
                      autoComplete: 'off'
                    }}
                    inputProps={{
                      ...params.inputProps,
                      autoComplete: 'off',
                      spellCheck: 'false'
                    }}
                  />
                )}
              />
          );
        }
        
        // Handle regular text fields
        return (
            <TextField
              key={fieldName}
              style={{ marginBottom: '16px' }}
              fullWidth
              margin="dense"
              variant="outlined"
              id={`owner.address.${fieldName}`}
              name={`owner.address.${fieldName}`}
              label={getI18Translation(`owner_address_${fieldName}`)}
              required={isFieldRequired(fieldName)}
              value={localFields[fieldName]}
              onChange={handleLocalChange(fieldName)}
              onBlur={handleBlur(fieldName)}
              placeholder={getI18Translation(`owner_address_${fieldName}_placeholder`)}
              InputProps={{
                autoComplete: 'off'
              }}
              inputProps={{
                autoComplete: 'off',
                spellCheck: 'false'
              }}
            />
        );
      })}
    </View>
  );
};

function _BankAccountForm(props) {
  const { t } = useTranslation(['common']);
  const { showComplexFields, item, initialCurrency } = props;
  
  // Always call useSelector unconditionally
  const reduxSettingsConfig = useSelector(configSettingsSelector);
  const userAddresses = useSelector(userAddressesSelector);
  const userProfile = useSelector(userProfileSelector);
  
  // Then use props.settingsConfig if available, otherwise use the redux value
  const settingsConfig = props.settingsConfig || reduxSettingsConfig;
  const bankConfig = settingsConfig?.bank || {};
  
  // V2 Configuration state
  const [selectedCountry, setSelectedCountry] = useState('');
  const [selectedBankCurrency, setSelectedBankCurrency] = useState(''); // This is the bank currency (USD, EUR)
  const [availableCountries, setAvailableCountries] = useState([]);
  const [availableBankCurrencies, setAvailableBankCurrencies] = useState([]);
  const [isInitialized, setIsInitialized] = useState(false);
  
  // Store the original app currency for reference
  const appCurrency = initialCurrency; // USDC_SOL, EURC, etc.
  
  // Ref to store formik instance for updating currencies when country changes
  const formikRef = React.useRef(null);
  
  // Check if we're using V2 configuration
  const isV2 = isV2Config(bankConfig);
  
  // Check if we should show the bank currency selector
  // For withdrawals, check if multiple bank currencies are available for the selected country
  const showCurrencySelector = isV2 && selectedCountry && (() => {
    const availableCurrencies = getAvailableBankCurrenciesForCountry(bankConfig, selectedCountry, 'withdraw');
    return availableCurrencies.length > 1;
  })();
  
  // Get user's country from their profile/address data (or CloudFlare as fallback)
  const userCountry = useMemo(() => {
    return getUserCountry(userAddresses, userProfile);
  }, [userAddresses, userProfile]);
  
  
  // Get all countries for fallback
  const allCountries = useMemo(() => {
    const countryNames = orderBy(getNames());
    return countryNames.map(country => ({
      label: country,
      code: getCode(country)
    }));
  }, []);

  // Initial setup - runs once on mount
  useEffect(() => {
    if (!isV2 || isInitialized) return;

    // Step 1: Determine available countries for withdrawals
    let countries = [];
    if (appCurrency) {
      countries = getSupportedCountries(bankConfig, appCurrency, 'withdraw');
    } else {
      // Settings mode - show all countries that support any currency for withdrawals
      // Get all app currencies from currencySupport including action overrides
      const baseCurrencies = Object.keys(bankConfig.currencySupport || {});
      const withdrawCurrencies = Object.keys(bankConfig.actionOverrides?.withdraw?.currencySupport || {});
      const allAppCurrencies = [...new Set([...baseCurrencies, ...withdrawCurrencies])];
      const allSupportedCountries = new Set();
      
      // For each app currency, get its supported countries for withdrawals
      allAppCurrencies.forEach(currency => {
        const supportedCountries = getSupportedCountries(bankConfig, currency, 'withdraw');
        supportedCountries.forEach(country => {
          allSupportedCountries.add(country.code);
        });
      });
      
      // Filter all countries to only include those that are supported
      countries = allCountries.filter(country => allSupportedCountries.has(country.code));
    }
    setAvailableCountries(countries);

    // Step 2: Determine initial country with new IP-based logic
    let initialCountry = '';
    if (item) {
      // Editing existing account - normalize country value to country code
      // IMPORTANT: Prioritize branch_address (bank location) over owner address (person location)
      // This is because the bank's country determines which banking zone and currencies are available
      const rawCountry = item.branch_address?.country || item.owner?.address?.country || '';
      
      // Convert country name to code if needed
      if (rawCountry) {
        // Check if it's already a 2-letter code
        if (rawCountry.length === 2) {
          initialCountry = rawCountry.toUpperCase();
        } else {
          // Try to find the country by name and get its code
          try {
            const countryCode = getCode(rawCountry);
            if (countryCode) {
              initialCountry = countryCode;
            } else {
              // If getCode fails, try to find in available countries
              const matchedCountry = countries.find(c => 
                c.label.toLowerCase() === rawCountry.toLowerCase() ||
                c.code === rawCountry.toUpperCase()
              );
              if (matchedCountry) {
                initialCountry = matchedCountry.code;
              } else {
                // Last resort - use the raw value if it's a 2-letter code
                initialCountry = rawCountry.length === 2 ? rawCountry.toUpperCase() : '';
              }
            }
          } catch (e) {
            // If conversion fails, check if it's in the available countries
            const matchedCountry = countries.find(c => 
              c.label.toLowerCase() === rawCountry.toLowerCase()
            );
            if (matchedCountry) {
              initialCountry = matchedCountry.code;
            }
          }
        }
      }
    } else {
      // New account - implement country selection based on user profile
      // Check if user's country is in the available countries list
      const userCountryAvailable = userCountry && countries.some(c => c.code === userCountry);
      
      if (userCountryAvailable) {
        // User's country is in the list - auto-select it
        initialCountry = userCountry;
      } else if (countries.length === 1) {
        // User's country not in list, but only one country available - auto-select it
        initialCountry = countries[0].code;
      }
      // else: User's country not in list and multiple countries available - don't auto-select
    }
    setSelectedCountry(initialCountry);

    // Step 3: Determine available currencies and initial currency
    let bankCurrencies = [];
    let initialBankCurrency = '';
    
    if (initialCountry) {
      // For withdrawals, use the new function that respects action overrides
      bankCurrencies = getAvailableBankCurrenciesForCountry(bankConfig, initialCountry, 'withdraw');
      
      if (item) {
        // Editing existing account - preserve existing bank_currency if set
        initialBankCurrency = item.bank_currency || item.currencies?.[0]?.code || item.currencies?.[0] || '';
      } else if (bankCurrencies.length > 0) {
        // New account - auto-select currency
        if (appCurrency) {
          // Withdraw mode - prefer matching bank currency
          const preferredBankCurrency = getBankCurrency(bankConfig, appCurrency);
          if (bankCurrencies.includes(preferredBankCurrency)) {
            initialBankCurrency = preferredBankCurrency;
          } else {
            initialBankCurrency = bankCurrencies[0];
          }
        } else {
          // Settings mode - use first available currency
          initialBankCurrency = bankCurrencies[0];
        }
      }
    }
    
    setAvailableBankCurrencies(bankCurrencies);
    setSelectedBankCurrency(initialBankCurrency);
    setIsInitialized(true);

  }, [isV2, bankConfig, appCurrency, item, allCountries, isInitialized, userCountry]);

  // Handle country changes after initialization
  useEffect(() => {
    if (!isV2 || !isInitialized || !selectedCountry) return;

    // For withdrawals, use the new function that respects action overrides
    const bankCurrencies = getAvailableBankCurrenciesForCountry(bankConfig, selectedCountry, 'withdraw');
    setAvailableBankCurrencies(bankCurrencies);

    // Auto-select currency when country changes
    if (bankCurrencies.length > 0 && !bankCurrencies.includes(selectedBankCurrency)) {
      // If app currency provided (withdraw mode), prefer matching bank currency
      if (appCurrency) {
        const preferredBankCurrency = getBankCurrency(bankConfig, appCurrency);
        if (bankCurrencies.includes(preferredBankCurrency)) {
          setSelectedBankCurrency(preferredBankCurrency);
        } else {
          setSelectedBankCurrency(bankCurrencies[0]);
        }
      } else {
        // Settings mode - use first available
        setSelectedBankCurrency(bankCurrencies[0]);
      }
    } else if (bankCurrencies.length === 1) {
      // Only one currency available - auto-select it
      setSelectedBankCurrency(bankCurrencies[0]);
    }

    // Update app currencies when country changes for withdrawals
    if (formikRef.current && !appCurrency) {
      // Only do this in settings mode (when no specific app currency is provided)
      const supportedAppCurrencies = getSupportedAppCurrenciesForCountry(bankConfig, selectedCountry, 'withdraw');
      
      if (!item) {
        // For new bank accounts, auto-select all supported currencies for withdrawals
        formikRef.current.setFieldValue('currencies', supportedAppCurrencies);
      } else {
        // For existing accounts, filter out unsupported currencies for withdrawals
        const currentCurrencies = formikRef.current.values.currencies || [];
        
        // Filter to keep only supported currencies for withdrawals
        const filteredCurrencies = currentCurrencies.filter(currency => 
          supportedAppCurrencies.includes(currency)
        );
        
        // Update formik if currencies were filtered out
        if (filteredCurrencies.length !== currentCurrencies.length) {
          formikRef.current.setFieldValue('currencies', filteredCurrencies);
        }
      }
    }

  }, [selectedCountry, bankConfig, isV2, isInitialized, appCurrency, item]);
  

  const fields = useMemo(() => {
    // =======================================================================
    // V2 CONFIGURATION (Primary Path)
    // =======================================================================
    if (isV2) {
      if (!selectedCountry || !selectedBankCurrency) {
        return []; // No fields until both country and bank currency are selected
      }
      
      const requiredFieldNames = getRequiredFields(bankConfig, selectedCountry, selectedBankCurrency);
      
      // V2: Respect configuration order, no custom sorting
      // Address fields will be handled separately by OwnerAddressFields component
      return requiredFieldNames
        .filter(fieldName => {
          // Filter out owner address fields - they'll be handled by OwnerAddressFields component
          return !fieldName.startsWith('owner_address_');
        })
        .map(fieldName => {
          // Map V2 field names to form field configurations
          const fieldMapping = {
            'name': { ...Inputs.name }, // Already has correct label: 'account_name'
            'number': { ...Inputs.number }, // Already has correct label
            'routing_number': { ...Inputs.routing_number },
            'type': { ...Inputs.type },
            'iban': { ...Inputs.iban },
            'bic': { ...Inputs.bic },
            'bank_name': { ...Inputs.bank_name },
            'clabe': { ...Inputs.clabe }, // Mexican CLABE number
            'owner_full_name': { ...Inputs.owner_full_name },
            'owner_first_name': { ...Inputs.owner_first_name },
            'owner_last_name': { ...Inputs.owner_last_name },
            'owner_email_address': { ...Inputs.owner_email },
            'owner_phone_number': { ...Inputs.owner_phone },
            'owner_company_name': { ...Inputs.owner_company_name },
            'owner_ein_tin': { ...Inputs.owner_ein_tin },
            'owner_cpf_cpnj': { ...Inputs.owner_cpf_cpnj },
          };

          const field = fieldMapping[fieldName] || { 
            name: fieldName, 
            label: t(fieldName, fieldName.replace(/_/g, ' '))
          };

          // Mark field as required if it's in the required fields list
          const isFieldRequired = requiredFieldNames.includes(fieldName);
          if (isFieldRequired) {
            field.validation = { required: true };
          }

          return field;
        }).filter(Boolean);
    }

    // =======================================================================
    // V1 CONFIGURATION (Legacy Fallback - TODO: Remove after V2 migration)
    // =======================================================================
    const empty = EMPTY_BANK_ACCOUNT;
    
    // V1 ONLY: Get configuration
    const hideFields = isArray(settingsConfig?.bank?.hideFields)
      ? settingsConfig?.bank?.hideFields
      : [];
      
    const explicitFields = isArray(settingsConfig?.bank?.fields)
      ? settingsConfig?.bank?.fields
      : [];

    const _fields = [];
    
    // If explicit fields are specified, only use those fields
    if (explicitFields.length > 0) {
      
      // Process explicit fields
      explicitFields.forEach(fieldName => {
        // Skip if in hideFields
        if (hideFields.includes(fieldName)) {
          return;
        }
        
        // Handle complex fields
        if (fieldName === 'owner' && showComplexFields) {
          if (!hideFields?.includes('owner.full_name')) {
            _fields.push(Inputs.owner_full_name);
          }
          if (!hideFields?.includes('owner.first_name')) {
            _fields.push(Inputs.owner_first_name); 
          }
          if (!hideFields?.includes('owner.last_name')) {
            _fields.push(Inputs.owner_last_name);
          }
          if (!hideFields?.includes('owner.email_address')) {
            _fields.push(Inputs.owner_email);
          }
          if (!hideFields?.includes('owner.phone_number')) {
            _fields.push(Inputs.owner_phone);
          }
          if (!hideFields?.includes('owner.company_name')) {
            _fields.push(Inputs.owner_company_name);
          }
          if (!hideFields?.includes('owner.ein_tin')) {
            _fields.push(Inputs.owner_ein_tin);
          }
          if (!hideFields?.includes('owner.cpf_cpnj')) {
            _fields.push(Inputs.owner_cpf_cpnj);
          }
        } else if (fieldName === 'branch_address' && showComplexFields) {
          _fields.push({
            name: 'branch_address.line_1',
            label: t('branch_address_line_1'),
            placeholder: 'e.g. 123 Main St',
          });
          _fields.push({
            name: 'branch_address.city',
            label: t('branch_address_city'),
            placeholder: 'e.g. New York',
          });
          _fields.push({
            name: 'branch_address.country',
            label: t('branch_address_country'),
            type: 'country',
            placeholder: 'e.g. United States',
          });
        } else if (fieldName !== 'metadata') {
          // Regular field
          const field = { ...Inputs?.[fieldName] };
          
          if (!field) {
            return;
          }
          
          // Override specific field labels with translations
          if (fieldName === 'number') {
            field.label = t('account_number');
          } else if (fieldName === 'name') {
            field.label = t('account_name');
          } else {
            field.label = t(fieldName);
          }
          
          _fields.push(field);
        }
      });
    } else {
      // No explicit fields specified, use all fields from EMPTY_BANK_ACCOUNT
      
      Object.keys(empty).forEach(key => {
        // Skip metadata as it's not for user input
        if (key === 'metadata') {
          return;
        } else if (showComplexFields && key === 'owner') {
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.full_name')) {
            const ownerFullNameField = {
              name: 'owner.full_name',
              label: 'account_holder_name',
              placeholder: 'e.g. John Smith',
              title: 'Account holder name'
            };
            _fields.push(ownerFullNameField);
          }
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.first_name')) {
            const ownerFirstNameField = {
              name: 'owner.first_name',
              label: 'account_holder_name',
              placeholder: 'e.g. John',
              title: 'Account holder name'
            };
            _fields.push(ownerFirstNameField);
          }
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.last_name')) {
            const ownerLastNameField = {
              name: 'owner.last_name',
              label: 'account_holder_name',
              placeholder: 'e.g. Smith',
              title: 'Account holder name'
            };
            _fields.push(ownerLastNameField);
          }
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.email_address')) {
            const ownerEmailField = {
              name: 'owner.email_address',
              label: 'owner_email',
              type: 'email',
              placeholder: 'e.g. john@example.com',
              title: 'Owner email'
            };
            _fields.push(ownerEmailField);
          }
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.phone_number')) {
            const ownerPhoneField = {
              name: 'owner.phone_number',
              label: 'owner_phone',
              type: 'mobile',
              placeholder: 'e.g. +1234567890',
              title: 'Owner phone'
            };
            _fields.push(ownerPhoneField);
          }
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.company_name')) {
            const ownerCompanyField = {
              name: 'owner.company_name',
              label: 'company_name',
              placeholder: 'e.g. Acme Corp',
              title: 'Company name'
            };
            _fields.push(ownerCompanyField);
          }
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.ein_tin')) {
            const ownerEinField = {
              name: 'owner.ein_tin',
              label: 'ein_tin',
              placeholder: 'e.g. 12-3456789',
              title: 'EIN/TIN'
            };
            _fields.push(ownerEinField);
          }
          if (!hideFields?.includes('owner') && !hideFields?.includes('owner.cpf_cpnj')) {
            const ownerCpfField = {
              name: 'owner.cpf_cpnj',
              label: 'cpf_cpnj',
              placeholder: 'e.g. 123.456.789-00',
              title: 'CPF/CPNJ'
            };
            _fields.push(ownerCpfField);
          }
          
          // Owner address fields are NOT included by default
          // They should only be included when explicitly specified in the configuration
          // Nothing to add here
        } else if (showComplexFields && key === 'branch_address') {
          if (!hideFields?.includes('branch_address') && !hideFields?.includes('branch_address.line_1')) {
            const branchLine1Field = {
              name: 'branch_address.line_1',
              label: t('branch_address_line_1'),
              placeholder: 'e.g. 123 Main St',
            };
            _fields.push(branchLine1Field);
          }
          if (!hideFields?.includes('branch_address') && !hideFields?.includes('branch_address.city')) {
            const branchCityField = {
              name: 'branch_address.city',
              label: t('branch_address_city'),
              placeholder: 'e.g. New York',
            };
            _fields.push(branchCityField);
          }
          if (!hideFields?.includes('branch_address') && !hideFields?.includes('branch_address.country')) {
            const branchCountryField = {
              name: 'branch_address.country',
              label: t('branch_address_country'),
              type: 'country',
              placeholder: 'e.g. United States',
            };
            _fields.push(branchCountryField);
          }
        } else if (key !== 'owner' && key !== 'branch_address' && !hideFields?.includes(key)) {
          const field = { ...Inputs?.[key] };
          
          if (!field) {
            return;
          }
          
          // Override specific field labels with translations
          if (key === 'number') {
            field.label = t('account_number');
          } else if (key === 'name') {
            field.label = t('account_name');
          } else {
            field.label = t(key);
          }
          
          _fields.push(field);
        } else {
        }
      });
    }

    
    // Filter out any undefined fields
    return _fields.filter(field => field && field.name);
    // =======================================================================
    // END V1 CONFIGURATION
    // =======================================================================
  }, [isV2, selectedCountry, selectedBankCurrency, bankConfig, t, settingsConfig, showComplexFields]);


  // =======================================================================
  // V2 COUNTRY/CURRENCY SELECTION COMPONENT
  // =======================================================================
  
  
  const renderV2CountryCurrencySelection = () => {
    if (!isV2) return null;

    return (
      <>
        <Autocomplete
          style={{ marginBottom: '16px' }}
          id="bank.country"
          options={availableCountries}
          value={availableCountries.find(c => c.code === selectedCountry) || null}
          onChange={(_, newValue) => {
            setSelectedCountry(newValue ? newValue.code : '');
          }}
          fullWidth
          getOptionLabel={(option) => option.label}
          renderOption={(option) => (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Flag
                code={option.code}
                style={{ marginRight: 10, width: 20, height: 15 }}
              />
              {option.label}
            </div>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              fullWidth
              margin="dense"
              variant="outlined"
              label={t('country')}
              required={true}
              placeholder={t('select_country')}
              InputProps={{
                ...params.InputProps,
                autoComplete: 'off',
                startAdornment: selectedCountry && (
                  <Flag
                    code={selectedCountry}
                    style={{
                      marginRight: 5,
                      width: 25,
                      height: 15,
                      marginLeft: 8
                    }}
                  />
                )
              }}
              inputProps={{
                ...params.inputProps,
                autoComplete: 'off',
                spellCheck: 'false'
              }}
            />
          )}
        />

        {showCurrencySelector && (
          <Input
            key={`bank_currency_${selectedBankCurrency}`}
            field={{
              name: 'bank_currency',  // This will automatically translate via t('bank_currency')
              type: 'autocomplete',
              validation: { required: true },
              options: availableBankCurrencies.map(currency => ({
                value: currency,
                label: currency
              })),
              disabled: !selectedCountry
            }}
            formikProps={{
              values: { bank_currency: selectedBankCurrency },
              handleChange: (e) => {
                setSelectedBankCurrency(e.target.value);
              },
              setFieldValue: (_, value) => {
                setSelectedBankCurrency(value);
              },
              touched: { bank_currency: false },
              errors: {}
            }}
          />
        )}
      </>
    );
  };

  const handleSubmit = async formikProps => {
    const { type, onSaveSuccess } = props;
    const { values, setSubmitting, setStatus } = formikProps;
    
    const stripIbanSpaces = (iban) => (typeof iban === 'string' ? iban.replace(/\s+/g, '') : iban);

    // =======================================================================
    // V2 SUBMIT LOGIC (Primary Path)
    // =======================================================================
    if (isV2) {
      // In V2, we still use the form currencies (app currencies like USDC_SOL), 
      // and selectedBankCurrency is an additional bank_currency field (USD, EUR)
      const newCurrencies = values.currencies;
      setSubmitting(true);
      
      try {
        // Process form values and ensure country is set correctly
        const processedValues = {
          ...values,
          currencies: newCurrencies,
          // V2: Map bank currency to bank_currency field
          bank_currency: selectedBankCurrency,
        };

        processedValues.iban = stripIbanSpaces(processedValues.iban);

        // V2: Build branch_address with only non-empty fields
        const branchAddressData = {};
        
        // Add existing branch_address fields if they have values
        if (processedValues.branch_address) {
          Object.keys(processedValues.branch_address).forEach(key => {
            const val = processedValues.branch_address[key];
            if (val && (typeof val !== 'string' || val.trim() !== '')) {
              branchAddressData[key] = val;
            }
          });
        }
        
        // Add country if selected
        if (selectedCountry) {
          branchAddressData.country = selectedCountry;
        }
        
        // Only set branch_address if it has fields
        if (Object.keys(branchAddressData).length > 0) {
          processedValues.branch_address = branchAddressData;
        } else {
          delete processedValues.branch_address;
        }

        // V2: Only include fields that are in the required fields list
        const requiredFieldNames = getRequiredFields(bankConfig, selectedCountry, selectedBankCurrency);
        
        // Check if any owner fields are required
        const hasOwnerFields = requiredFieldNames.some(f => f.startsWith('owner'));
        
        if (hasOwnerFields) {
          const ownerData = {};
          
          // Helper to check if a value has actual content
          const hasValue = (val) => val && val.trim && val.trim() !== '';
          
          // For update operations, we need to handle fields differently
          const isUpdating = !!processedValues.id;
          
          // Check all possible owner field names and include any that have values
          // This is more inclusive than checking only required field names
          const ownerFieldChecks = [
            { config: 'owner_full_name', api: 'full_name', sources: ['owner_full_name', 'owner.full_name'] },
            { config: 'owner_first_name', api: 'first_name', sources: ['owner_first_name', 'owner.first_name'] },
            { config: 'owner_last_name', api: 'last_name', sources: ['owner_last_name', 'owner.last_name'] },
            { config: 'owner_email_address', api: 'email_address', sources: ['owner_email_address', 'owner.email_address'] },
            { config: 'owner_phone_number', api: 'phone_number', sources: ['owner_phone_number', 'owner.phone_number'] },
            { config: 'owner_company_name', api: 'company_name', sources: ['owner_company_name', 'owner.company_name'] },
            { config: 'owner_ein_tin', api: 'ein_tin', sources: ['owner_ein_tin', 'owner.ein_tin'] },
            { config: 'owner_cpf_cpnj', api: 'cpf_cpnj', sources: ['owner_cpf_cpnj', 'owner.cpf_cpnj'] }
          ];
          
          ownerFieldChecks.forEach(({ config, api, sources }) => {
            // Check if this field is in required fields OR if we have a value for it
            const isRequired = requiredFieldNames.includes(config);
            
            // Check all possible sources for the value, including nested owner object
            let val = '';
            for (const source of sources) {
              if (values[source] && hasValue(values[source])) {
                val = values[source];
                break;
              }
            }
            
            // Also check the nested owner object if it exists
            if (!val && values.owner && values.owner[api] && hasValue(values.owner[api])) {
              val = values.owner[api];
            }
            
            if (hasValue(val)) {
              // Field has a value, include it
              ownerData[api] = val;
            }
          });
          
          // Handle owner address fields
          const hasOwnerAddressFields = requiredFieldNames.some(f => f.startsWith('owner_address_'));
          
          if (hasOwnerAddressFields) {
            const addressData = {};
            
            // Only add fields that are required and have actual values (not empty strings)
            // Check both flat format (owner_address_*) and nested format (owner.address.*)
            // IMPORTANT: Check string key format first as it contains the updated values from OwnerAddressFields
            if (requiredFieldNames.includes('owner_address_line_1')) {
              const val = values['owner.address.line_1'] || values['owner_address_line_1'] || values.owner?.address?.line_1;
              if (hasValue(val)) addressData.line_1 = val;
            }
            if (requiredFieldNames.includes('owner_address_line_2')) {
              const val = values['owner.address.line_2'] || values['owner_address_line_2'] || values.owner?.address?.line_2;
              if (hasValue(val)) addressData.line_2 = val;
            }
            if (requiredFieldNames.includes('owner_address_city')) {
              const val = values['owner.address.city'] || values['owner_address_city'] || values.owner?.address?.city;
              if (hasValue(val)) addressData.city = val;
            }
            if (requiredFieldNames.includes('owner_address_state_province')) {
              const val = values['owner.address.state_province'] || values['owner_address_state_province'] || values.owner?.address?.state_province;
              if (hasValue(val)) addressData.state_province = val;
            }
            if (requiredFieldNames.includes('owner_address_country')) {
              const val = values['owner.address.country'] || values['owner_address_country'] || values.owner?.address?.country;
              if (hasValue(val)) addressData.country = val;
            }
            if (requiredFieldNames.includes('owner_address_postal_code')) {
              const val = values['owner.address.postal_code'] || values['owner_address_postal_code'] || values.owner?.address?.postal_code;
              if (hasValue(val)) addressData.postal_code = val;
            }
            if (requiredFieldNames.includes('owner_address_state_code')) {
              const val = values['owner.address.state_code'] || values['owner_address_state_code'] || values.owner?.address?.state_code;
              if (hasValue(val)) addressData.state_code = val;
            }
            
            // Only add address object if it has any fields
            if (Object.keys(addressData).length > 0) {
              ownerData.address = addressData;
            }
          }
          
          // Only set processedValues.owner if we have any owner data
          if (Object.keys(ownerData).length > 0) {
            processedValues.owner = ownerData;
            
            // For updates, only handle fields that are safe to null
            // Don't send address field at all to avoid validation errors
            if (isUpdating && item?.owner) {
              // Only explicitly clear text fields that are safe to null
              if (!requiredFieldNames.includes('owner_middle_name') && item.owner.middle_name) {
                processedValues.owner.middle_name = null;
              }
              if (!requiredFieldNames.includes('owner_address_text') && item.owner.address_text) {
                processedValues.owner.address_text = null;
              }
              
              // For required fields that were in original but are now empty
              const ownerFieldMapping = {
                'owner_first_name': 'first_name',
                'owner_last_name': 'last_name',
                'owner_full_name': 'full_name',
                'owner_email_address': 'email_address',
                'owner_phone_number': 'phone_number',
                'owner_company_name': 'company_name',
                'owner_ein_tin': 'ein_tin',
                'owner_cpf_cpnj': 'cpf_cpnj'
              };
              
              Object.entries(ownerFieldMapping).forEach(([configField, apiField]) => {
                if (requiredFieldNames.includes(configField)) {
                  // This field is required
                  if (!processedValues.owner[apiField]) {
                    // Field is required but not set (empty) - check if it exists in original
                    if (item.owner[apiField]) {
                      // Field exists in original but is now empty - explicitly set to null to clear
                      processedValues.owner[apiField] = null;
                    }
                  }
                }
              });
              
              // Handle address fields for updates
              if (processedValues.owner.address) {
                // Address was included, check for fields that need to be nulled
                const addressFieldMapping = {
                  'owner_address_line_1': 'line_1',
                  'owner_address_line_2': 'line_2',
                  'owner_address_city': 'city',
                  'owner_address_state_province': 'state_province',
                  'owner_address_country': 'country',
                  'owner_address_postal_code': 'postal_code',
                  'owner_address_state_code': 'state_code'
                };
                
                Object.entries(addressFieldMapping).forEach(([configField, apiField]) => {
                  if (requiredFieldNames.includes(configField)) {
                    // This field is required
                    if (!processedValues.owner.address[apiField]) {
                      // Field is required but not set (empty) - check if it exists in original
                      if (item.owner?.address?.[apiField]) {
                        // Field exists in original but is now empty - explicitly set to null to clear
                        processedValues.owner.address[apiField] = null;
                      }
                    }
                  }
                });
              }
            }
          } else if (isUpdating && item?.owner && hasOwnerFields) {
            // If we're updating and had owner data but now all fields are empty,
            // send an empty owner object to clear it
            processedValues.owner = {};
          }
        }

        // Clean up flattened fields
        delete processedValues['owner.address.line_1'];
        delete processedValues['owner.address.line_2'];
        delete processedValues['owner.address.city'];
        delete processedValues['owner.address.state_province'];
        delete processedValues['owner.address.country'];
        delete processedValues['owner.address.postal_code'];
        delete processedValues['owner.address.state_code'];
        delete processedValues['owner.full_name'];
        delete processedValues['owner.first_name'];
        delete processedValues['owner.last_name'];
        delete processedValues['owner.email_address'];
        delete processedValues['owner.phone_number'];
        delete processedValues['owner.company_name'];
        delete processedValues['owner.ein_tin'];
        delete processedValues['owner.cpf_cpnj'];
        // V2: Clean up flat field names
        delete processedValues['owner_full_name'];
        delete processedValues['owner_first_name'];
        delete processedValues['owner_last_name'];
        delete processedValues['owner_email_address'];
        delete processedValues['owner_phone_number'];
        delete processedValues['owner_company_name'];
        delete processedValues['owner_ein_tin'];
        delete processedValues['owner_cpf_cpnj'];
        delete processedValues['owner_address_line_1'];
        delete processedValues['owner_address_line_2'];
        delete processedValues['owner_address_city'];
        delete processedValues['owner_address_state_province'];
        delete processedValues['owner_address_country'];
        delete processedValues['owner_address_postal_code'];
        delete processedValues['owner_address_state_code'];

        // Continue with existing submit logic using processedValues
        // Only include fields that are required in the configuration
        const editableFields = {
          action: 'withdraw', // Always include action
        };
        
        // Add bank_currency if it has a value
        if (processedValues.bank_currency) {
          editableFields.bank_currency = processedValues.bank_currency;
        }
        
        // Add branch address if it has fields
        if (processedValues.branch_address && Object.keys(processedValues.branch_address).length > 0) {
          editableFields.branch_address = processedValues.branch_address;
        }
        
        // Helper to check if a value is not empty
        const hasValue = (val) => val && (typeof val !== 'string' || val.trim() !== '');
        
        // Only include other fields if they're in the required fields list and have values
        if (requiredFieldNames.includes('name') && hasValue(processedValues.name)) {
          editableFields.name = processedValues.name;
        }
        if (requiredFieldNames.includes('number') && hasValue(processedValues.number)) {
          editableFields.number = processedValues.number;
        }
        if (requiredFieldNames.includes('type') && hasValue(processedValues.type)) {
          editableFields.type = processedValues.type;
        }
        if (requiredFieldNames.includes('bank_name') && hasValue(processedValues.bank_name)) {
          editableFields.bank_name = processedValues.bank_name;
        }
        if (requiredFieldNames.includes('bank_code') && hasValue(processedValues.bank_code)) {
          editableFields.bank_code = processedValues.bank_code;
        }
        if (requiredFieldNames.includes('branch_code') && hasValue(processedValues.branch_code)) {
          editableFields.branch_code = processedValues.branch_code;
        }
        if (requiredFieldNames.includes('swift') && hasValue(processedValues.swift)) {
          editableFields.swift = processedValues.swift;
        }
        if (requiredFieldNames.includes('iban') && hasValue(processedValues.iban)) {
          editableFields.iban = processedValues.iban;
        }
        if (requiredFieldNames.includes('routing_number') && hasValue(processedValues.routing_number)) {
          editableFields.routing_number = processedValues.routing_number;
        }
        if (requiredFieldNames.includes('bic') && hasValue(processedValues.bic)) {
          editableFields.bic = processedValues.bic;
        }
        if (requiredFieldNames.includes('clabe') && hasValue(processedValues.clabe)) {
          editableFields.clabe = processedValues.clabe;
        }
        
        // Include owner if any owner fields were processed
        if (processedValues.owner && Object.keys(processedValues.owner).length > 0) {
          editableFields.owner = processedValues.owner;
        }

        // Determine if we're creating a new bank account or updating an existing one
        let resp;
        if (processedValues.id) {
          // Update existing bank account
          resp = await updateItem('bankAccounts', editableFields, processedValues.id);
        } else {
          // Create new bank account
          resp = await createBankAccount(editableFields);
        }
        // ============================================================================
        // V2 BEHAVIOR: Bank accounts are NOT attached to Rehive currencies
        // Instead, they only have a bank_currency field (USD, EUR, etc.)
        // This allows cross-currency withdrawals where any app currency can use
        // any bank account as long as the zones match
        // ============================================================================
        if (!isV2) {
          // V1 BEHAVIOR: Attach bank accounts to specific Rehive currencies
          const oldCurrencies = resp.currencies.map(item => item.code);
          const toAdd = difference(newCurrencies, oldCurrencies);
          let i = 0;
          for (i = 0; i < toAdd.length; i++) {
            await addBankAccountCurrency(resp.id, toAdd[i]);
          }
          const toRemove = difference(oldCurrencies, newCurrencies);
          for (i = 0; i < toRemove.length; i++) {
            await deleteBankAccountCurrency(resp.id, toRemove[i]);
          }
        }
        // V2: No currency attachment needed - bank_currency field handles this
        onSaveSuccess(type, resp);
      } catch (error) {
        setStatus({ error: error.message });
      }
      setSubmitting(false);
      return;
    }

    // =======================================================================
    // V1 SUBMIT LOGIC (Legacy Fallback - TODO: Remove after V2 migration)
    // =======================================================================
    const newCurrencies = values.currencies;
    setSubmitting(true);
    try {
      // Get configuration to know which fields are shown
      const hideFields = isArray(settingsConfig?.bank?.hideFields)
        ? settingsConfig?.bank?.hideFields
        : [];
      const explicitFields = isArray(settingsConfig?.bank?.fields)
        ? settingsConfig?.bank?.fields
        : [];
      
      // Build editable fields based on configuration
      const editableFields = {
        action: 'withdraw', // Always include action
      };

      const sanitizedIban = stripIbanSpaces(values.iban);
      
      // Helper function to check if a field should be included
      const shouldIncludeField = (fieldName) => {
        // If explicit fields are defined, only include fields that are explicitly listed
        if (explicitFields.length > 0) {
          return explicitFields.includes(fieldName) && !hideFields.includes(fieldName);
        }
        // Otherwise, include all fields except those in hideFields
        return !hideFields.includes(fieldName);
      };
      
      // Helper to check if a value is not empty
      const hasValue = (val) => val && (typeof val !== 'string' || val.trim() !== '');
      
      // Only include fields that are shown in the configuration and have actual values
      if (shouldIncludeField('name') && hasValue(values.name)) {
        editableFields.name = values.name;
      }
      if (shouldIncludeField('number') && hasValue(values.number)) {
        editableFields.number = values.number;
      }
      if (shouldIncludeField('type') && hasValue(values.type)) {
        editableFields.type = values.type;
      }
      if (shouldIncludeField('bank_name') && hasValue(values.bank_name)) {
        editableFields.bank_name = values.bank_name;
      }
      if (shouldIncludeField('bank_code') && hasValue(values.bank_code)) {
        editableFields.bank_code = values.bank_code;
      }
      if (shouldIncludeField('branch_code') && hasValue(values.branch_code)) {
        editableFields.branch_code = values.branch_code;
      }
      if (shouldIncludeField('swift') && hasValue(values.swift)) {
        editableFields.swift = values.swift;
      }
      if (shouldIncludeField('iban') && hasValue(sanitizedIban)) {
        editableFields.iban = sanitizedIban;
      }
      if (shouldIncludeField('routing_number') && hasValue(values.routing_number)) {
        editableFields.routing_number = values.routing_number;
      }
      if (shouldIncludeField('clabe') && hasValue(values.clabe)) {
        editableFields.clabe = values.clabe;
      }
      
      // Handle branch_address fields
      if (shouldIncludeField('branch_address') && values.branch_address) {
        const branchAddressData = {};
        if (!hideFields.includes('branch_address.line_1') && hasValue(values.branch_address.line_1)) {
          branchAddressData.line_1 = values.branch_address.line_1;
        }
        if (!hideFields.includes('branch_address.city') && hasValue(values.branch_address.city)) {
          branchAddressData.city = values.branch_address.city;
        }
        if (!hideFields.includes('branch_address.country') && hasValue(values.branch_address.country)) {
          branchAddressData.country = values.branch_address.country;
        }
        if (Object.keys(branchAddressData).length > 0) {
          editableFields.branch_address = branchAddressData;
        }
      }
      
      // Handle owner fields
      if (shouldIncludeField('owner') && values.owner) {
        const ownerData = {};
        
        // Check individual owner fields
        if (!hideFields.includes('owner.full_name') && hasValue(values.owner.full_name)) {
          ownerData.full_name = values.owner.full_name;
        }
        if (!hideFields.includes('owner.first_name') && hasValue(values.owner.first_name)) {
          ownerData.first_name = values.owner.first_name;
        }
        if (!hideFields.includes('owner.last_name') && hasValue(values.owner.last_name)) {
          ownerData.last_name = values.owner.last_name;
        }
        if (!hideFields.includes('owner.email_address') && hasValue(values.owner.email_address)) {
          ownerData.email_address = values.owner.email_address;
        }
        if (!hideFields.includes('owner.phone_number') && hasValue(values.owner.phone_number)) {
          ownerData.phone_number = values.owner.phone_number;
        }
        if (!hideFields.includes('owner.company_name') && hasValue(values.owner.company_name)) {
          ownerData.company_name = values.owner.company_name;
        }
        if (!hideFields.includes('owner.ein_tin') && hasValue(values.owner.ein_tin)) {
          ownerData.ein_tin = values.owner.ein_tin;
        }
        if (!hideFields.includes('owner.cpf_cpnj') && hasValue(values.owner.cpf_cpnj)) {
          ownerData.cpf_cpnj = values.owner.cpf_cpnj;
        }
        
        // Handle owner address fields - only include if they're explicitly in the config
        const hasOwnerAddressInConfig = explicitFields.some(field => 
          field.startsWith('owner_address_') || field === 'owner_address'
        );
        
        if (hasOwnerAddressInConfig && values.owner.address) {
          const addressData = {};
          
          // Check each address field individually
          if (explicitFields.includes('owner_address_line_1') && !hideFields.includes('owner_address_line_1') && hasValue(values.owner.address.line_1)) {
            addressData.line_1 = values.owner.address.line_1;
          }
          if (explicitFields.includes('owner_address_line_2') && !hideFields.includes('owner_address_line_2') && hasValue(values.owner.address.line_2)) {
            addressData.line_2 = values.owner.address.line_2;
          }
          if (explicitFields.includes('owner_address_city') && !hideFields.includes('owner_address_city') && hasValue(values.owner.address.city)) {
            addressData.city = values.owner.address.city;
          }
          if (explicitFields.includes('owner_address_state_province') && !hideFields.includes('owner_address_state_province') && hasValue(values.owner.address.state_province)) {
            addressData.state_province = values.owner.address.state_province;
          }
          if (explicitFields.includes('owner_address_country') && !hideFields.includes('owner_address_country') && hasValue(values.owner.address.country)) {
            addressData.country = values.owner.address.country;
          }
          if (explicitFields.includes('owner_address_postal_code') && !hideFields.includes('owner_address_postal_code') && hasValue(values.owner.address.postal_code)) {
            addressData.postal_code = values.owner.address.postal_code;
          }
          if (explicitFields.includes('owner_address_state_code') && !hideFields.includes('owner_address_state_code') && hasValue(values.owner.address.state_code)) {
            addressData.state_code = values.owner.address.state_code;
          }
          
          if (Object.keys(addressData).length > 0) {
            ownerData.address = addressData;
          }
        }
        
        if (Object.keys(ownerData).length > 0) {
          editableFields.owner = ownerData;
        }
      }

      // Determine if we're creating a new bank account or updating an existing one
      let resp;
      if (values.id) {
        // Update existing bank account
        resp = await updateItem('bankAccounts', editableFields, values.id);
      } else {
        // Create new bank account
        resp = await createBankAccount(editableFields);
      }
      // V1 ONLY: Attach currencies to bank account
      // (V2 config should not reach this code path, but adding check for safety)
      if (!isV2Config(bankConfig)) {
        const oldCurrencies = resp.currencies.map(item => item.code);
        const toAdd = difference(newCurrencies, oldCurrencies);
        let i = 0;
        for (i = 0; i < toAdd.length; i++) {
          await addBankAccountCurrency(resp.id, toAdd[i]);
        }
        const toRemove = difference(oldCurrencies, newCurrencies);
        for (i = 0; i < toRemove.length; i++) {
          await deleteBankAccountCurrency(resp.id, toRemove[i]);
        }
      }
      onSaveSuccess(type, resp);
    } catch (error) {
      setStatus({ error: error.message });
    }
    setSubmitting(false);
  };

  const contentRender = () => {
    const { item, onDetailClose, initialCurrency, noPadding } = props;
    
    // Title is now handled within OwnerAddressFields component where translations work

    // Get hideFields and explicitFields configuration
    const hideFields = isArray(settingsConfig?.bank?.hideFields)
      ? settingsConfig?.bank?.hideFields
      : [];
      
    const explicitFields = isArray(settingsConfig?.bank?.fields)
      ? settingsConfig?.bank?.fields
      : [];
    

    // Create a properly structured initialValues object with nested fields
    let initialValues = {};
    
    if (item) {
      // If editing an existing item
      initialValues = { 
        ...item, 
        currencies: item.currencies.map(item => item.code),
        bank_currency: item.bank_currency || '',  // Add bank_currency field
        clabe: item.clabe || '',  // Explicitly initialize CLABE for Mexican accounts
        // Ensure nested fields are properly initialized
        'owner.full_name': item.owner?.full_name || '',
        'owner.first_name': item.owner?.first_name || '',
        'owner.last_name': item.owner?.last_name || '',
        'owner.email_address': item.owner?.email_address || '',
        'owner.phone_number': item.owner?.phone_number || '',
        'owner.company_name': item.owner?.company_name || '',
        'owner.ein_tin': item.owner?.ein_tin || '',
        'owner.cpf_cpnj': item.owner?.cpf_cpnj || '',
        'owner.address.line_1': item.owner?.address?.line_1 || '',
        'owner.address.line_2': item.owner?.address?.line_2 || '',
        'owner.address.city': item.owner?.address?.city || '',
        'owner.address.state_province': item.owner?.address?.state_province || '',
        'owner.address.country': item.owner?.address?.country || '',
        'owner.address.postal_code': item.owner?.address?.postal_code || '',
        'owner.address.state_code': item.owner?.address?.state_code || '',
        // V2: Also populate flat field names for V2 fields
        'owner_address_line_1': item.owner?.address?.line_1 || '',
        'owner_address_line_2': item.owner?.address?.line_2 || '',
        'owner_address_city': item.owner?.address?.city || '',
        'owner_address_state_province': item.owner?.address?.state_province || '',
        'owner_address_country': item.owner?.address?.country || '',
        'owner_address_postal_code': item.owner?.address?.postal_code || '',
        'owner_address_state_code': item.owner?.address?.state_code || '',
        'branch_address.line_1': item.branch_address?.line_1 || '',
        'branch_address.city': item.branch_address?.city || '',
        'branch_address.country': item.branch_address?.country || '',
        // Also initialize the field format used in inputs
        'owner_full_name': item.owner?.full_name || '',
        'owner_first_name': item.owner?.first_name || '',
        'owner_last_name': item.owner?.last_name || '',
        'owner_email_address': item.owner?.email_address || '',
        'owner_phone_number': item.owner?.phone_number || '',
        'owner_company_name': item.owner?.company_name || '',
        'owner_ein_tin': item.owner?.ein_tin || '',
        'owner_cpf_cpnj': item.owner?.cpf_cpnj || '',
      };
      
    } else {
      // If creating a new item
      initialValues = {
        ...EMPTY_BANK_ACCOUNT,
        // V1: Initialize with currencies, V2: Empty currencies array (not used)
        currencies: isV2 ? [] : (initialCurrency ? [initialCurrency] : []),
        // Initialize nested fields with empty strings
        'owner.full_name': '',
        'owner.first_name': '',
        'owner.last_name': '',
        'owner.email_address': '',
        'owner.phone_number': '',
        'owner.company_name': '',
        'owner.ein_tin': '',
        'owner.cpf_cpnj': '',
        'owner.address.line_1': '',
        'owner.address.line_2': '',
        'owner.address.city': '',
        'owner.address.state_province': '',
        'owner.address.country': '',
        'owner.address.postal_code': '',
        'owner.address.state_code': '',
        // V2: Also populate flat field names for V2 fields
        'owner_full_name': '',
        'owner_first_name': '',
        'owner_last_name': '',
        'owner_email_address': '',
        'owner_phone_number': '',
        'owner_company_name': '',
        'owner_ein_tin': '',
        'owner_cpf_cpnj': '',
        'owner_address_line_1': '',
        'owner_address_line_2': '',
        'owner_address_city': '',
        'owner_address_state_province': '',
        'owner_address_country': '',
        'owner_address_postal_code': '',
        'owner_address_state_code': '',
        'branch_address.line_1': '',
        'branch_address.city': '',
        'branch_address.country': '',
      };
      
    }

    let schema = {};
    
    // V1: Require currencies, V2: Add validation for required fields
    if (!isV2) {
      schema.currencies = yup.array().min(1, 'At least one currency is required');
    } else {
      // V2: Add validation for required fields
      if (selectedCountry && selectedBankCurrency) {
        const requiredFieldNames = getRequiredFields(bankConfig, selectedCountry, selectedBankCurrency);
        
        // Add validation for basic required fields
        if (requiredFieldNames.includes('name')) {
          schema.name = yup.string().required('Account name is required');
        }
        if (requiredFieldNames.includes('number')) {
          schema.number = yup.string().required('Account number is required');
        }
        if (requiredFieldNames.includes('type')) {
          schema.type = yup.string().required('Account type is required');
        }
        if (requiredFieldNames.includes('bank_name')) {
          schema.bank_name = yup.string().required('Bank name is required');
        }
        if (requiredFieldNames.includes('bank_code')) {
          schema.bank_code = yup.string().required('Bank code is required');
        }
        if (requiredFieldNames.includes('branch_code')) {
          schema.branch_code = yup.string().required('Branch code is required');
        }
        if (requiredFieldNames.includes('swift')) {
          schema.swift = yup.string().required('SWIFT code is required');
        }
        if (requiredFieldNames.includes('iban')) {
          schema.iban = yup.string().required('IBAN is required');
        }
        if (requiredFieldNames.includes('routing_number')) {
          schema.routing_number = yup.string().required('Routing number is required');
        }
        if (requiredFieldNames.includes('bic')) {
          schema.bic = yup.string().required('BIC is required');
        }
        if (requiredFieldNames.includes('clabe')) {
          schema.clabe = yup.string().required('CLABE is required');
        }
        
        // Add validation for owner fields
        if (requiredFieldNames.includes('owner_full_name')) {
          schema.owner_full_name = yup.string().required('Owner full name is required');
        }
        if (requiredFieldNames.includes('owner_first_name')) {
          schema.owner_first_name = yup.string().required('Owner first name is required');
        }
        if (requiredFieldNames.includes('owner_last_name')) {
          schema.owner_last_name = yup.string().required('Owner last name is required');
        }
        if (requiredFieldNames.includes('owner_email_address')) {
          schema.owner_email_address = yup.string().email('Invalid email').required('Owner email is required');
        }
        if (requiredFieldNames.includes('owner_phone_number')) {
          schema.owner_phone_number = yup.string().required('Owner phone number is required');
        }
        if (requiredFieldNames.includes('owner_company_name')) {
          schema.owner_company_name = yup.string().required('Company name is required');
        }
        if (requiredFieldNames.includes('owner_ein_tin')) {
          schema.owner_ein_tin = yup.string().required('EIN/TIN is required');
        }
        if (requiredFieldNames.includes('owner_cpf_cpnj')) {
          schema.owner_cpf_cpnj = yup.string().required('CPF/CPNJ is required');
        }
        
        // Add validation for owner address fields - use the actual field names from the form
        if (requiredFieldNames.includes('owner_address_line_1')) {
          schema['owner.address.line_1'] = yup.string().required('Address line 1 is required');
        }
        if (requiredFieldNames.includes('owner_address_line_2')) {
          schema['owner.address.line_2'] = yup.string().required('Address line 2 is required');
        }
        if (requiredFieldNames.includes('owner_address_city')) {
          schema['owner.address.city'] = yup.string().required('City is required');
        }
        if (requiredFieldNames.includes('owner_address_state_province')) {
          schema['owner.address.state_province'] = yup.string().required('State/Province is required');
        }
        if (requiredFieldNames.includes('owner_address_country')) {
          schema['owner.address.country'] = yup.string().required('Country is required');
        }
        if (requiredFieldNames.includes('owner_address_postal_code')) {
          schema['owner.address.postal_code'] = yup.string().required('Postal code is required');
        }
        if (requiredFieldNames.includes('owner_address_state_code')) {
          schema['owner.address.state_code'] = yup.string().required('State code is required');
        }
      }
    }
    
    const formSchema = yup.object().shape(schema);

    return (
      <Formik
        initialValues={initialValues}
        validationSchema={formSchema}
        enableReinitialize={true}
        validateOnMount={true}
        onSubmit={(values, formikBag) => {
          const processedValues = { ...values };
          
          // Process owner fields - check for both nested fields and config-style fields
          if (values['owner.full_name'] || values['owner.first_name'] || values['owner.last_name'] || 
              values['owner.email_address'] || values['owner.phone_number'] || values['owner.company_name'] ||
              values['owner.ein_tin'] || values['owner.cpf_cpnj'] ||
              values['owner.address.line_1'] || values['owner.address.line_2'] || 
              values['owner.address.city'] || values['owner.address.state_province'] || 
              values['owner.address.country'] || values['owner.address.postal_code'] || 
              values['owner.address.state_code'] ||
              values['owner_full_name']) {
            
            // Initialize owner object if it doesn't exist
            processedValues.owner = processedValues.owner || {};
            
            // Add basic owner fields - map config-style fields to API structure
            processedValues.owner = {
              ...processedValues.owner,
              // Map owner_full_name (from config) to owner.full_name (API structure)
              full_name: values['owner_full_name'] || values['owner.full_name'] || '',
              first_name: values['owner.first_name'] || '',
              last_name: values['owner.last_name'] || '',
              email_address: values['owner.email_address'] || '',
              phone_number: values['owner.phone_number'] || '',
              company_name: values['owner.company_name'] || '',
              ein_tin: values['owner.ein_tin'] || '',
              cpf_cpnj: values['owner.cpf_cpnj'] || '',
            };
            
            // Process owner address fields - check for both nested fields and config-style fields
            if (values['owner.address.line_1'] || values['owner.address.line_2'] || 
                values['owner.address.city'] || values['owner.address.state_province'] || 
                values['owner.address.country'] || values['owner.address.postal_code'] || 
                values['owner.address.state_code'] ||
                values['owner_address_line_1'] || values['owner_address_line_2'] ||
                values['owner_address_city'] || values['owner_address_state_province'] ||
                values['owner_address_country'] || values['owner_address_postal_code'] ||
                values['owner_address_state_code']) {
              
              // Initialize address object if it doesn't exist
              processedValues.owner.address = processedValues.owner.address || {};
              
              // Map config-style fields to API structure
              // IMPORTANT: Check string key format FIRST as it contains updated values from OwnerAddressFields
              processedValues.owner.address = {
                ...processedValues.owner.address,
                line_1: values['owner.address.line_1'] || values['owner_address_line_1'] || values.owner?.address?.line_1 || '',
                line_2: values['owner.address.line_2'] || values['owner_address_line_2'] || values.owner?.address?.line_2 || '',
                city: values['owner.address.city'] || values['owner_address_city'] || values.owner?.address?.city || '',
                state_province: values['owner.address.state_province'] || values['owner_address_state_province'] || values.owner?.address?.state_province || '',
                country: values['owner.address.country'] || values['owner_address_country'] || values.owner?.address?.country || '',
                postal_code: values['owner.address.postal_code'] || values['owner_address_postal_code'] || values.owner?.address?.postal_code || '',
                state_code: values['owner.address.state_code'] || values['owner_address_state_code'] || values.owner?.address?.state_code || '',
              };
            }
          }
          
          // Process branch address fields
          if (values['branch_address.line_1'] || values['branch_address.city'] || 
              values['branch_address.country']) {
            processedValues.branch_address = {
              ...(processedValues.branch_address || {}),
              line_1: values['branch_address.line_1'] || '',
              city: values['branch_address.city'] || '',
              country: values['branch_address.country'] || '',
            };
          }
          
          // Clean up flattened fields
          delete processedValues['owner.full_name'];
          delete processedValues['owner.first_name'];
          delete processedValues['owner.last_name'];
          delete processedValues['owner.email_address'];
          delete processedValues['owner.phone_number'];
          delete processedValues['owner.company_name'];
          delete processedValues['owner.ein_tin'];
          delete processedValues['owner.cpf_cpnj'];
          delete processedValues['owner.address.line_1'];
          delete processedValues['owner.address.line_2'];
          delete processedValues['owner.address.city'];
          delete processedValues['owner.address.state_province'];
          delete processedValues['owner.address.country'];
          delete processedValues['owner.address.postal_code'];
          delete processedValues['owner.address.state_code'];
          delete processedValues['branch_address.line_1'];
          delete processedValues['branch_address.city'];
          delete processedValues['branch_address.country'];
          
          // Also remove config-style fields after processing
          delete processedValues['owner_full_name'];
          delete processedValues['owner_address_line_1'];
          delete processedValues['owner_address_line_2'];
          delete processedValues['owner_address_city'];
          delete processedValues['owner_address_state_province'];
          delete processedValues['owner_address_country'];
          delete processedValues['owner_address_postal_code'];
          delete processedValues['owner_address_state_code'];
          
          handleSubmit({ ...formikBag, values: processedValues });
        }}>
        {formikProps => {
          // Store formik reference for country change handling
          formikRef.current = formikProps;
          
          const nestedValues = {
            ...formikProps.values,
            'owner.full_name': formikProps.values.owner?.full_name || '',
            'owner.first_name': formikProps.values.owner?.first_name || '',
            'owner.last_name': formikProps.values.owner?.last_name || '',
            'owner.email_address': formikProps.values.owner?.email_address || '',
            'owner.phone_number': formikProps.values.owner?.phone_number || '',
            'owner.company_name': formikProps.values.owner?.company_name || '',
            'owner.ein_tin': formikProps.values.owner?.ein_tin || '',
            'owner.cpf_cpnj': formikProps.values.owner?.cpf_cpnj || '',
            'owner.address.line_1': formikProps.values.owner?.address?.line_1 || '',
            'owner.address.line_2': formikProps.values.owner?.address?.line_2 || '',
            'owner.address.city': formikProps.values.owner?.address?.city || '',
            'owner.address.state_province': formikProps.values.owner?.address?.state_province || '',
            'owner.address.country': formikProps.values.owner?.address?.country || '',
            'owner.address.postal_code': formikProps.values.owner?.address?.postal_code || '',
            'owner.address.state_code': formikProps.values.owner?.address?.state_code || '',
            'branch_address.line_1': formikProps.values.branch_address?.line_1 || '',
            'branch_address.city': formikProps.values.branch_address?.city || '',
            'branch_address.country': formikProps.values.branch_address?.country || '',
            // V2: Include flat field values from formikProps.values (they should be there)
            'owner_full_name': formikProps.values['owner_full_name'] ?? formikProps.values.owner?.full_name ?? '',
            'owner_first_name': formikProps.values['owner_first_name'] ?? formikProps.values.owner?.first_name ?? '',
            'owner_last_name': formikProps.values['owner_last_name'] ?? formikProps.values.owner?.last_name ?? '',
            'owner_address_line_1': formikProps.values['owner_address_line_1'] ?? formikProps.values.owner?.address?.line_1 ?? '',
            'owner_address_line_2': formikProps.values['owner_address_line_2'] ?? formikProps.values.owner?.address?.line_2 ?? '',
            'owner_address_city': formikProps.values['owner_address_city'] ?? formikProps.values.owner?.address?.city ?? '',
            'owner_address_state_province': formikProps.values['owner_address_state_province'] ?? formikProps.values.owner?.address?.state_province ?? '',
            'owner_address_country': formikProps.values['owner_address_country'] ?? formikProps.values.owner?.address?.country ?? selectedCountry ?? '',
            'owner_address_postal_code': formikProps.values['owner_address_postal_code'] ?? formikProps.values.owner?.address?.postal_code ?? '',
            'owner_address_state_code': formikProps.values['owner_address_state_code'] ?? formikProps.values.owner?.address?.state_code ?? '',
            // Include CLABE field explicitly for Mexican bank accounts
            'clabe': formikProps.values.clabe || '',
          };
          
          return (
            <Form style={{ width: '100%' }}>
              <View ph={noPadding ? 0 : 2} w={'100%'}>
                
                {/* =================================================================== */}
                {/* V2 COUNTRY/CURRENCY SELECTION (Primary Path) */}
                {/* =================================================================== */}
                {renderV2CountryCurrencySelection()}
                
                {/* =================================================================== */}
                {/* FORM FIELDS (V2: Show only when country/bank currency selected, V1: Always show) */}
                {/* =================================================================== */}
                {(!isV2 || (selectedCountry && selectedBankCurrency)) && (
                  <>
                    {/* Regular fields - rendered in configuration order */}
                    {fields.map((field, index) => {
                      if (field?.name === 'currencies' || (!isV2 && field?.name?.startsWith('owner.address.'))) {
                        return null;
                      }
                      
                      return (
                        <Input
                          key={field?.name || index}
                          field={field}
                          formikProps={{
                            ...formikProps,
                            values: nestedValues,
                            // Custom handleChange for nested fields
                            handleChange: e => {
                              const { name, value } = e.target;
                              
                              // For nested fields, use setFieldValue directly
                              if (name && name.includes('.')) {
                                formikProps.setFieldValue(name, value);
                                formikProps.setFieldTouched(name, true, false);
                              } else {
                                formikProps.handleChange(e);
                              }
                            },
                            // Custom setFieldValue for nested fields
                            setFieldValue: (name, value) => {
                              formikProps.setFieldValue(name, value);
                            },
                            // Custom setFieldTouched for nested fields
                            setFieldTouched: (name, touched = true, shouldValidate = true) => {
                              formikProps.setFieldTouched(name, touched, shouldValidate);
                            }
                          }}
                        />
                      );
                    })}

                    {/* V2: Show OwnerAddressFields when any owner address field is required */}
                    {isV2 && (() => {
                      const requiredFieldNames = getRequiredFields(bankConfig, selectedCountry, selectedBankCurrency);
                      const hasOwnerAddressFields = requiredFieldNames.some(field => field.startsWith('owner_address_'));
                      
                      return hasOwnerAddressFields && (
                        <OwnerAddressFields 
                          formikProps={formikProps} 
                          hideFields={[]} 
                          explicitFields={requiredFieldNames}
                          showTitle={true}
                        />
                      );
                    })()}

                    {/* V1 ONLY: Direct owner address fields - only render when explicitly included in config */}
                    {!isV2 && explicitFields.some(field => field.startsWith('owner_address_') || field === 'owner_address') && (
                      <OwnerAddressFields 
                        formikProps={formikProps} 
                        hideFields={hideFields} 
                        explicitFields={explicitFields}
                        showTitle={true}
                      />
                    )}

                    {/* ================================================================= */}
                    {/* CURRENCY SELECTION: V1 vs V2 BEHAVIOR */}
                    {/* ================================================================= */}
                    {/* V1: Bank accounts are attached to specific Rehive currencies */}
                    {/* V2: Bank accounts use bank_currency only, no currency attachment */}
                    {!isV2 && (
                      <AccountCurrencyList
                        formik
                        setValue={value =>
                          formikProps.setFieldValue('currencies', value)
                        }
                        values={formikProps.values.currencies}
                        item={item}
                        supportedCurrencies={null}
                        protectedCurrencies={appCurrency && !item ? [appCurrency] : []}
                      />
                    )}
                    {/* V2: No currency attachment needed - bank_currency field handles cross-currency support */}
                  </>
                )}

                <ErrorOutput>
                  {formikProps.status && formikProps.status.error}
                </ErrorOutput>
              </View>
              <PageButtons
                items={[
                  {
                    id: 'cancel',
                    capitalize: true,
                    onPress: onDetailClose,
                    variant: 'text',
                  },
                  {
                    label: 'save',
                    capitalize: true,
                    type: 'submit',
                    disabled: 
                      !formikProps.isValid || 
                      formikProps.isSubmitting || 
                      (isV2 && (!selectedCountry || !selectedBankCurrency)) || // V2: Require country/bank currency selection
                      (!isV2 && !formikProps.dirty), // V1: Require form changes
                    loading: formikProps.isSubmitting,
                  },
                ]}
                layout={'material'}
              />
            </Form>
          );
        }}
      </Formik>
    );
  };

  return contentRender();
}

const BankAccountForm = context(_BankAccountForm);

export { BankAccountForm };
