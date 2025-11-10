/**
 * Utility functions for extracting blockchain information from transactions
 */

/**
 * Extract blockchain type from transaction metadata
 * @param {Object} transaction - The transaction object
 * @param {Object} companyCurrency - The company currency object
 * @returns {string|null} - The blockchain type or null if not found
 */
export const getTransactionBlockchain = (transaction, companyCurrency) => {
  if (!transaction?.metadata) return null;

  const { metadata, subtype } = transaction;
  const { service_bitcoin, service_stellar, native_context } = metadata;

  // First check if we have explicit chain information in display_details
  if (native_context?.display_details?.chain?.value) {
    return native_context.display_details.chain.value.toLowerCase();
  }
  
  if (native_context?.display_details?.destination_chain?.value) {
    return native_context.display_details.destination_chain.value.toLowerCase();
  }

  // Check for blockchain information in native_context
  if (native_context?.crypto?.blockchain) {
    return native_context.crypto.blockchain.toLowerCase();
  }

  if (native_context?.blockchain_details?.chain) {
    return native_context.blockchain_details.chain.toLowerCase();
  }

  // Check company currency for blockchain info
  if (companyCurrency?.metadata?.native_context?.crypto?.blockchain) {
    return companyCurrency.metadata.native_context.crypto.blockchain.toLowerCase();
  }

  // Check for Solana-specific patterns
  const hasSolanaAddressFormat = 
    native_context?.display_details &&
    Object.entries(native_context.display_details).some(
      ([key, detail]) => 
        (key.includes('address') || key === 'destination') && 
        detail?.value && 
        /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(detail.value)
    );

  if (hasSolanaAddressFormat || 
      (native_context?.bridge === true && native_context?.crypto?.blockchain === 'solana')) {
    return 'solana';
  }

  // Fallback to legacy service detection
  if (service_stellar) {
    return 'stellar';
  }

  if (service_bitcoin) {
    return 'bitcoin';
  }

  // Check for crypto subtypes and try to infer blockchain
  const isCrypto = subtype === 'send_crypto' || subtype === 'deposit_crypto';
  if (isCrypto && transaction.currency?.crypto?.blockchain) {
    return transaction.currency.crypto.blockchain.toLowerCase();
  }

  return null;
};

/**
 * Map blockchain type to a display-friendly name
 * @param {string} blockchain - The blockchain type
 * @returns {string} - Display-friendly blockchain name
 */
export const getBlockchainDisplayName = blockchain => {
  if (!blockchain) return '';
  
  const blockchainLower = blockchain.toLowerCase();
  
  switch (blockchainLower) {
    case 'bitcoin':
      return 'Bitcoin';
    case 'stellar':
      return 'Stellar';
    case 'ethereum':
      return 'Ethereum';
    case 'solana':
      return 'Solana';
    case 'binance':
    case 'bsc':
      return 'Binance Smart Chain';
    default:
      return blockchain.charAt(0).toUpperCase() + blockchain.slice(1);
  }
};