import { get } from 'lodash';
import SubtypeCopyConfig, { getSubtypeCopyConfig } from '../config/SubtypeCopy';
import { standardizeString } from '@nuage/shared/utils/general';
import { useAppConfig } from '@nuage/shared/hooks/useAppConfig';
import { getManualProcessingSubtypes } from 'util/bankConfig';

export function getMainTransaction(transactions) {
  return get(transactions, 0);
}

/**
 * Get the effective status for a transaction, considering manual withdrawal metadata
 * @param {Object} transaction - The transaction object
 * @param {Object} bankConfig - Optional bank configuration to check for manual processing subtypes
 * @returns {string} The effective status to display
 */
export function getEffectiveStatus(transaction, bankConfig = null) {
  if (!transaction) return null;

  const { status, subtype, metadata } = transaction;

  // Check if this is a manual withdrawal transaction
  // Use configured subtypes if bankConfig is available, otherwise fall back to defaults
  const { debitSubtype, creditSubtype } = bankConfig
    ? getManualProcessingSubtypes(bankConfig)
    : { debitSubtype: 'withdraw_transfer', creditSubtype: 'deposit_transfer' };

  if (subtype === debitSubtype || subtype === creditSubtype) {
    const secondaryStatus = metadata?.native_context?.secondary_status;

    if (secondaryStatus) {
      const normalizedStatus = secondaryStatus.toLowerCase();

      // Check if secondary status is failed
      const isSecondaryFailed =
        normalizedStatus === 'failed' ||
        normalizedStatus === 'failure' ||
        normalizedStatus === 'error';

      if (isSecondaryFailed) {
        return 'Failed';
      }

      // Check for various "complete" status values
      const isSecondaryComplete =
        normalizedStatus === 'complete' ||
        normalizedStatus === 'completed' ||
        normalizedStatus === 'success' ||
        normalizedStatus === 'successful';

      // If Rehive status is Complete but secondary status indicates processing, show as Pending
      if (status === 'Complete' && !isSecondaryComplete) {
        return 'Pending';
      }
    }
  }

  return status;
}

export function filterTransactionCollections(collections, currency) {
  return collections.filter(
    collection =>
      collection.transactions.findIndex(
        transaction =>
          get(transaction, ['currency', 'code']) ===
          get(currency, ['currency', 'code']),
      ) !== -1,
  );
}

export function filterTransactions(transactions, currency) {
  return transactions.filter(
    transaction =>
      get(transaction, ['currency', 'code']) ===
      get(currency, ['currency', 'code']),
  );
}

export function useSubtypeCopy(transaction, crypto, bankConfig = null) {
  let { metadata, tx_type, subtype } = transaction;
  const { data: appConfig } = useAppConfig();

  // Use effective status to handle manual withdrawals with external processing
  const status = getEffectiveStatus(transaction, bankConfig);

  // Get configured manual processing subtypes
  const { debitSubtype, creditSubtype } = bankConfig
    ? getManualProcessingSubtypes(bankConfig)
    : { debitSubtype: 'withdraw_transfer', creditSubtype: 'deposit_transfer' };

  let identifier = {};

  // Check if this is a manual withdrawal using configured subtype
  const isManualWithdrawal = subtype === debitSubtype || subtype === creditSubtype;

  // Handle all withdraw subtypes (including custom ones like withdraw_ach)
  // Also handle fee-related withdraw subtypes like send_withdraw_manual
  if (subtype && (subtype.startsWith('withdraw') || subtype.startsWith('send_withdraw_') || subtype.startsWith('receive_withdraw_'))) {
    const accountIdentifier =
      get(transaction, ['metadata', 'native_context', 'account']) ||
      get(transaction, ['metadata', 'rehive_context', 'account']);

    if (isManualWithdrawal) {
      // For manual withdrawal transfers, prioritize the bank account over partner user
      // The bank account is stored in metadata when the transfer is created
      identifier = accountIdentifier ||
        get(transaction, ['metadata', 'native_context', 'external_withdrawal', 'destination_account']) ||
        get(transaction, ['metadata', 'rehive_context', 'user']) ||
        get(transaction, ['partner', 'user']);
    } else {
      identifier = accountIdentifier;
    }
  } else {
    switch (subtype) {
    case 'buy':
    case 'sell':
    case 'transfer':
    case 'send_transfer':
    case 'receive_transfer':
      identifier = metadata;
      break;
    case 'send_deposit_manual':
      identifier =
        get(transaction, ['partner', 'user']) ||
        get(metadata, ['rehive_context', 'user']) ||
        metadata;
      break;
    case 'deposit_sepa':
      /*
       * SEPA DEPOSIT METADATA HANDLING
       * 
       * For SEPA deposits from Bridge service, we need to pass the full metadata
       * so that the identifier function can access both:
       * - metadata.native_context.account.owner.{first_name, last_name}
       * - metadata.service_bridge.source.sender_name (fallback)
       * 
       * This differs from other transaction types that might only need specific
       * nested objects like partner.user or service-specific metadata.
       */
      identifier = metadata;
      break;
    case 'deposit_ach_push':
      /*
       * ACH PUSH DEPOSIT METADATA HANDLING
       * 
       * For ACH push deposits from Bridge service, we need to pass the full metadata
       * so that the identifier function can access:
       * - metadata.native_context.account.owner.full_name
       * - metadata.native_context.account.user.{first_name, last_name}
       * - metadata.service_bridge.source.{sender_name, description}
       * - metadata.native_context.account.{bank_name, name, number}
       * 
       * ACH transactions have more complex fallback logic due to varying
       * data quality from different banks and payment processors.
       */
      identifier = metadata;
      break;
    case 'receive':
    case 'send':
    case 'send_mass':
    default:
      if (metadata?.service_payment_requests?.request) {
        if (subtype === 'send_email') {
          identifier =
            metadata?.service_payment_requests?.request?.requestor_identifier;
        } else if (
          subtype === 'receive_email' ||
          subtype === 'receive_payment'
        ) {
          identifier =
            metadata?.service_payment_requests?.request?.payer_identifier;
        } else {
          identifier = get(transaction, ['partner', 'user']);
        }
      } else {
        identifier = get(transaction, ['partner', 'user']);
      }
      if (!identifier) {
        identifier = get(transaction, ['metadata', 'rehive_context']);
      }
      if (!identifier) {
        identifier = get(transaction, ['metadata', 'service_stellar']);
      }
      if (!identifier) {
        identifier = get(transaction, ['metadata', 'service_bitcoin']);
      }
        if (!identifier) {
          identifier = metadata;
        }
    }
  }

  const subtypeConfig = getSubtypeCopyConfig(subtype, appConfig, bankConfig);
  let typeConfig = {};
  if (subtypeConfig.both || (crypto && subtypeConfig.crypto)) {
    typeConfig = subtypeConfig.crypto
      ? subtypeConfig.crypto
      : get(subtypeConfig, 'both');
  } else if (subtypeConfig.fiat) {
    typeConfig = subtypeConfig.fiat;
  }
  let copyConfig = {};

  if (typeConfig.credit && tx_type.includes('credit')) {
    copyConfig = get(typeConfig, 'credit');
  } else if (typeConfig.debit && tx_type.includes('debit')) {
    copyConfig = get(typeConfig, 'debit');
  }

  let iconColor = 'primary';
  let iconName = tx_type
    ? tx_type === 'credit'
      ? 'received'
      : 'sent'
    : 'question';
  if (subtypeConfig && subtypeConfig.icon) {
    iconName = subtypeConfig.icon;
  }

  let color =
    tx_type === 'credit'
      ? 'positive'
      : tx_type === 'debit'
      ? 'negative'
      : 'grey';

  if (status === 'Pending' || status === 'Failed') {
    color = 'font';

    if (status === 'Pending') {
      iconName = 'pending';
      iconColor = 'font';
    } else if (status === 'Failed') {
      iconName = 'close';
      iconColor = 'negative';
    }
  }

  let text = get(
    getSubtypeCopyConfig('default', appConfig, bankConfig),
    ['both', tx_type, status],
    'Unknown transaction type',
  );
  let configStatus = copyConfig?.[status];
  text = configStatus ? configStatus : standardizeString(subtype);
  let image = null;

  if (identifier && typeof copyConfig.identifier === 'function') {
    try {
      // For manual processing transactions, don't show profile icon - use normal to/from icons
      if (!isManualWithdrawal) {
        image = get(identifier, 'profile');
      }
      text = text + copyConfig.identifier(identifier);
    } catch (e) {
      console.log('useSubtypeCopy -> e', e);
    }
  }

  return { text, color, iconName, iconColor, image };
}

export function getTransactionDetails(transaction) {}
