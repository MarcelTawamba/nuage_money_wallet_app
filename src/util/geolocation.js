/**
 * Utility functions for country detection
 */

/**
 * Get user's country from CloudFlare headers
 * CloudFlare automatically adds a CF-IPCountry header with the country code
 * This only works in production when the site is behind CloudFlare
 * @returns {string|null} Country code (e.g., 'US') or null if not available
 */
export const getCountryFromCloudFlare = () => {
  // In production, CloudFlare headers are accessible via a backend API
  // For now, this is a placeholder that returns null
  // In a real implementation, you'd get this from your backend API response
  // or from a meta tag/global variable set by the server
  
  // Check if CloudFlare country is available in a global variable or meta tag
  // This would be set by your backend when serving the HTML
  if (typeof window !== 'undefined' && window.__CF_COUNTRY__) {
    return window.__CF_COUNTRY__;
  }
  
  return null;
};

/**
 * Get user's country from their profile residency field
 * @param {Object} userProfile - User's profile from Redux store
 * @returns {string|null} Country code or null if not available
 */
export const getUserCountryFromProfile = (userProfile) => {
  // Check user profile residency field (most accurate for banking)
  if (userProfile?.items?.residency) {
    return userProfile.items.residency;
  }
  
  return null;
};

/**
 * Get user's country with fallback strategies
 * Priority: 1. User residency, 2. CloudFlare IP detection
 * @param {Object} userAddresses - User's addresses from Redux store (unused but kept for API compatibility)
 * @param {Object} userProfile - User's profile from Redux store
 * @returns {string|null} Country code or null if not available
 */
export const getUserCountry = (userAddresses, userProfile) => {
  // Priority 1: User's residency country (most accurate for banking)
  const profileCountry = getUserCountryFromProfile(userProfile);
  if (profileCountry) {
    return profileCountry;
  }
  
  // Priority 2: CloudFlare detected country (IP-based fallback)
  const cfCountry = getCountryFromCloudFlare();
  if (cfCountry) {
    return cfCountry;
  }
  
  // No country detected
  return null;
};