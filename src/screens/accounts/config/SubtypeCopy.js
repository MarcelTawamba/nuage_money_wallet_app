import { get } from 'lodash';
import { isManualProcessingSubtype } from 'util/bankConfig';

function ellipseConcat(string1, string2) {
  if (!string2) {
    string2 = string1;
  }
  const string2length = string2.length;
  return (
    string1.substring(0, 4) +
    '...' +
    string2.substring(string2length - 4, string2length)
  );
}

const identifierFunc = (item, type = 'email', debit) => {
  if (item.first_name) {
    return `${item.first_name} ${item.last_name ?? ''}`;
  }
  switch (type) {
    case 'fiat':
      const accNumLength = item?.number?.length ?? 0;
      const displayName = item?.name || item?.bank_name || item?.metadata?.name || 'Bank Account';
      const string =
        displayName +
        (item?.number?.length
          ? '...' + item?.number?.substring(accNumLength - 4, accNumLength)
          : '');
      return string;
    case 'crypto':
      const address = item.address
        ? item.address
        : debit
        ? item.recipient_public_address
          ? item.recipient_public_address
          : item.native_context?.display_details?.destination?.value
          ? item.native_context.display_details.destination.value
          : item.native_context?.send_details?.destination // Backwards compatibility for Stellar
        : item.sender_public_address;
      return address ? ellipseConcat(address) : '';
    case 'bridge_sepa':
      /* 
       * SEPA DEPOSIT SENDER NAME EXTRACTION
       * 
       * This handles extracting the sender's name for SEPA deposit transactions.
       * The data comes from Bridge service metadata in the transaction.
       * 
       * DATA SOURCE HIERARCHY (in order of preference):
       * 1. native_context.account.owner.{first_name, last_name}
       * 2. service_bridge.source.sender_name  
       * 3. service_bridge.source.reference (parsed)
       * 4. native_context.account.bank_name (e.g., "Revolut")
       * 5. native_context.account.name (e.g., "Bridge deposit account")
       * 6. native_context.account.iban (e.g., "Bank Account ...2034")
       * 7. "Bank Account" (ultimate fallback)
       */
      
      // PRIMARY SOURCE: Extract from native_context.account.owner
      // Expected structure: metadata.native_context.account.owner.{first_name, last_name}
      // Example: "Michail" + "Brynard" = "Michail Brynard"
      const ownerFirstName = item?.native_context?.account?.owner?.first_name;
      const ownerLastName = item?.native_context?.account?.owner?.last_name;
      const senderName = ownerFirstName && ownerLastName
        ? `${ownerFirstName} ${ownerLastName}`
        : null;
      
      if (senderName) {
        return senderName;
      }
      
      // FALLBACK 1: Use service_bridge.source.sender_name
      // Expected structure: metadata.service_bridge.source.sender_name
      // Example: "Michail Brynard" (direct string)
      const bridgeSenderName = item?.service_bridge?.source?.sender_name;
      if (bridgeSenderName) {
        return bridgeSenderName;
      }
      
      // FALLBACK 2: Parse sender name from reference text
      // Expected structure: metadata.service_bridge.source.reference
      // Example: "Payment from Michail Brynard: Sent from Revolut"
      const reference = item?.service_bridge?.source?.reference;
      if (reference && reference.includes('Payment from ')) {
        const nameMatch = reference.match(/Payment from ([^:]+)/);
        if (nameMatch && nameMatch[1]) {
          return nameMatch[1].trim();
        }
      }
      
      // FINAL FALLBACK: Use bank account information when no sender name is available
      // Expected structure: metadata.native_context.account.{bank_name, iban, name}
      // Examples: "Revolut", "Bank Account ...2034", "Bridge deposit account"
      const bankName = item?.native_context?.account?.bank_name;
      const accountName = item?.native_context?.account?.name;
      const iban = item?.native_context?.account?.iban;
      
      if (bankName) {
        return bankName;
      }
      
      if (accountName && accountName !== 'Bridge deposit account') {
        return accountName;
      }
      
      if (iban) {
        // Show last 4 digits of IBAN for identification
        const ibanLast4 = iban.slice(-4);
        return `Bank Account ...${ibanLast4}`;
      }
      
      // Ultimate fallback when no bank or sender information exists
      return 'Bank Account';
    case 'bridge_ach_push':
      /* 
       * ACH PUSH DEPOSIT SENDER NAME EXTRACTION
       * 
       * This handles extracting the sender's name for ACH push deposit transactions.
       * The data comes from Bridge service metadata in the transaction.
       * 
       * DATA SOURCE HIERARCHY (in order of preference):
       * 1. native_context.account.owner.full_name (e.g., "Helghardt Avenant")
       * 2. native_context.account.user.{first_name, last_name} (e.g., "Helghardt")
       * 3. service_bridge.source.sender_name (e.g., "BANK OF AMERICA")
       * 4. service_bridge.source.description (parsed sender name)
       * 5. native_context.account.bank_name (e.g., "Lead Bank") 
       * 6. native_context.account.name (e.g., custom account names)
       * 7. native_context.account.number (e.g., "Bank Account ...2506")
       * 8. "Bank Account" (ultimate fallback)
       */
      
      // PRIMARY SOURCE: Extract from native_context.account.owner.full_name
      // Expected structure: metadata.native_context.account.owner.full_name
      // Example: "Helghardt Avenant" (direct string)
      const ownerFullName = item?.native_context?.account?.owner?.full_name;
      if (ownerFullName) {
        return ownerFullName;
      }
      
      // FALLBACK 1: Use native_context.account.user.{first_name, last_name}
      // Expected structure: metadata.native_context.account.user.{first_name, last_name}
      // Example: "Helghardt" + "" = "Helghardt"
      const userFirstName = item?.native_context?.account?.user?.first_name;
      const userLastName = item?.native_context?.account?.user?.last_name;
      const userFullName = userFirstName && userLastName
        ? `${userFirstName} ${userLastName}`
        : userFirstName || userLastName || null;
      
      if (userFullName) {
        return userFullName;
      }
      
      // FALLBACK 2: Use service_bridge.source.sender_name (often bank name for ACH)
      // Expected structure: metadata.service_bridge.source.sender_name
      // Example: "BANK OF AMERICA" (might be bank, not individual)
      const achSenderName = item?.service_bridge?.source?.sender_name;
      if (achSenderName && !achSenderName.includes('BANK OF') && !achSenderName.includes('CHASE')) {
        // Only use if it doesn't look like a bank name
        return achSenderName;
      }
      
      // FALLBACK 3: Parse sender name from service_bridge.source.description
      // Expected structure: metadata.service_bridge.source.description
      // Example: "P2P BANK OF AMERICA HELGHARDT AVENA 250723 [HELGHARDT AVENANT]"
      const achDescription = item?.service_bridge?.source?.description;
      if (achDescription) {
        // Try to extract name from brackets first: [HELGHARDT AVENANT]
        const bracketMatch = achDescription.match(/\[([^\]]+)\]/);
        if (bracketMatch && bracketMatch[1]) {
          return bracketMatch[1];
        }
        
        // Try to extract from pattern after bank name
        const afterBankMatch = achDescription.match(/(?:BANK OF AMERICA|CHASE|WELLS FARGO)\s+([A-Z\s]+?)(?:\s+\d|$)/);
        if (afterBankMatch && afterBankMatch[1]) {
          return afterBankMatch[1].trim();
        }
      }
      
      // FALLBACK 4: Use bank name from native_context
      // Expected structure: metadata.native_context.account.bank_name
      // Example: "Lead Bank"
      const achBankName = item?.native_context?.account?.bank_name;
      if (achBankName) {
        return achBankName;
      }
      
      // FALLBACK 5: Use account name (excluding generic names)
      // Expected structure: metadata.native_context.account.name
      // Example: Custom account names (excluding "Bridge deposit account")
      const achAccountName = item?.native_context?.account?.name;
      if (achAccountName && achAccountName !== 'Bridge deposit account') {
        return achAccountName;
      }
      
      // FALLBACK 6: Use account number with last 4 digits
      // Expected structure: metadata.native_context.account.number
      // Example: "218954472506" -> "Bank Account ...2506"
      const achAccountNumber = item?.native_context?.account?.number;
      if (achAccountNumber) {
        const numberLast4 = achAccountNumber.toString().slice(-4);
        return `Bank Account ...${numberLast4}`;
      }
      
      // Ultimate fallback when no ACH sender information exists
      return 'Bank Account';
    case 'bridge_withdraw_sepa':
      /* 
       * SEPA WITHDRAWAL RECIPIENT NAME EXTRACTION
       * 
       * This handles extracting the recipient's name/bank for SEPA withdrawal transactions.
       * For withdrawals, the identifier receives the account object directly (not full metadata).
       * 
       * DATA SOURCE HIERARCHY (in order of preference):
       * 1. owner.{first_name, last_name} (recipient name)
       * 2. bank_name (e.g., "Revolut")
       * 3. iban (e.g., "Account NL76...2034")
       * 4. "Bank Account" (ultimate fallback)
       * 
       * NOTE: For withdrawals, item = metadata.native_context.account (already extracted)
       */
      
      // PRIMARY SOURCE: Extract recipient name directly from owner
      // Expected structure: item.owner.{first_name, last_name}
      // Example: "Michail" + "Brynard" = "Michail Brynard"
      const withdrawOwnerFirstName = item?.owner?.first_name;
      const withdrawOwnerLastName = item?.owner?.last_name;
      const withdrawRecipientName = withdrawOwnerFirstName && withdrawOwnerLastName
        ? `${withdrawOwnerFirstName} ${withdrawOwnerLastName}`
        : withdrawOwnerFirstName || withdrawOwnerLastName || null;
      
      if (withdrawRecipientName) {
        return withdrawRecipientName;
      }
      
      // FALLBACK 1: Use bank name
      // Expected structure: item.bank_name
      // Example: "Revolut" - Shows as "Withdrawal to Revolut"
      const withdrawBankName = item?.bank_name;
      if (withdrawBankName) {
        return withdrawBankName;
      }
      
      // FALLBACK 2: Use IBAN with masked format
      // Expected structure: item.iban
      // Example: "NL76REVO3936262034" -> "Account NL76...2034"
      const withdrawIban = item?.iban;
      if (withdrawIban) {
        const maskedWithdrawIban = withdrawIban.length > 8 
          ? `Account ${withdrawIban.substring(0, 4)}...${withdrawIban.slice(-4)}`
          : `Account ${withdrawIban}`;
        return maskedWithdrawIban;
      }
      
      // Ultimate fallback when no withdrawal recipient information exists
      return 'Bank Account';
    case 'bridge_withdraw_ach':
      /* 
       * ACH WITHDRAWAL RECIPIENT NAME EXTRACTION
       * 
       * This handles extracting the recipient's name/bank for ACH withdrawal transactions.
       * For withdrawals, the identifier receives the account object directly (not full metadata).
       * 
       * DATA SOURCE HIERARCHY (in order of preference):
       * 1. owner.full_name (recipient full name - includes business names like "Rehive Inc")
       * 2. owner.{first_name, last_name} (recipient name parts)
       * 3. bank_name (e.g., "Chase Bank", "Column NA")
       * 4. number (e.g., "Account ...1234")
       * 5. "Bank Account" (ultimate fallback)
       * 
       * NOTE: For withdrawals, item = metadata.native_context.account (already extracted)
       */
      
      // PRIMARY SOURCE: Extract recipient full name directly from owner
      // Expected structure: item.owner.full_name
      // Example: "John Doe" or "Rehive Inc"
      const achWithdrawFullName = item?.owner?.full_name;
      if (achWithdrawFullName) {
        return achWithdrawFullName;
      }
      
      // FALLBACK 1: Try first_name and last_name separately
      // Expected structure: item.owner.{first_name, last_name}
      // Example: "John" + "Doe" = "John Doe"
      const achWithdrawFirstName = item?.owner?.first_name;
      const achWithdrawLastName = item?.owner?.last_name;
      const achWithdrawName = achWithdrawFirstName && achWithdrawLastName
        ? `${achWithdrawFirstName} ${achWithdrawLastName}`
        : achWithdrawFirstName || achWithdrawLastName || null;
      
      if (achWithdrawName) {
        return achWithdrawName;
      }
      
      // FALLBACK 2: Use bank name
      // Expected structure: item.bank_name
      // Example: "Chase Bank" or "Column NA" - Shows as "Withdrawal to Column NA"
      const achWithdrawBankName = item?.bank_name;
      if (achWithdrawBankName) {
        return achWithdrawBankName;
      }
      
      // FALLBACK 3: Use account number with masked format
      // Expected structure: item.number
      // Example: "405990784837691" -> "Account ...7691"
      const achWithdrawAccountNumber = item?.number;
      if (achWithdrawAccountNumber) {
        const numberStr = achWithdrawAccountNumber.toString();
        const maskedNumber = numberStr.length > 4 
          ? `Account ...${numberStr.slice(-4)}`
          : `Account ${numberStr}`;
        return maskedNumber;
      }
      
      // Ultimate fallback when no ACH withdrawal recipient information exists
      return 'Bank Account';
    case 'bridge_withdraw_wire':
      /*
       * WIRE WITHDRAWAL RECIPIENT NAME EXTRACTION
       *
       * This handles extracting the recipient's name/bank for wire withdrawal transactions.
       * For withdrawals, the identifier receives the account object directly (not full metadata).
       *
       * DATA SOURCE HIERARCHY (in order of preference):
       * 1. owner.full_name (recipient full name - includes business names)
       * 2. owner.{first_name, last_name} (recipient name parts)
       * 3. bank_name (e.g., "JPMorgan Chase", "Bank of America")
       * 4. number (e.g., "Account ...1234")
       * 5. "Bank Account" (ultimate fallback)
       *
       * NOTE: For withdrawals, item = metadata.native_context.account (already extracted)
       */

      // PRIMARY SOURCE: Extract recipient full name directly from owner
      // Expected structure: item.owner.full_name
      // Example: "John Doe" or "Company Inc"
      const wireWithdrawFullName = item?.owner?.full_name;
      if (wireWithdrawFullName) {
        return wireWithdrawFullName;
      }

      // FALLBACK 1: Try first_name and last_name separately
      // Expected structure: item.owner.{first_name, last_name}
      // Example: "John" + "Doe" = "John Doe"
      const wireWithdrawFirstName = item?.owner?.first_name;
      const wireWithdrawLastName = item?.owner?.last_name;
      const wireWithdrawName = wireWithdrawFirstName && wireWithdrawLastName
        ? `${wireWithdrawFirstName} ${wireWithdrawLastName}`
        : wireWithdrawFirstName || wireWithdrawLastName || null;

      if (wireWithdrawName) {
        return wireWithdrawName;
      }

      // FALLBACK 2: Use bank name
      // Expected structure: item.bank_name
      // Example: "JPMorgan Chase" or "Bank of America"
      const wireWithdrawBankName = item?.bank_name;
      if (wireWithdrawBankName) {
        return wireWithdrawBankName;
      }

      // FALLBACK 3: Use account number with masked format
      // Expected structure: item.number
      // Example: "123456789012" -> "Account ...9012"
      const wireWithdrawAccountNumber = item?.number;
      if (wireWithdrawAccountNumber) {
        const numberStr = wireWithdrawAccountNumber.toString();
        const maskedNumber = numberStr.length > 4
          ? `Account ...${numberStr.slice(-4)}`
          : `Account ${numberStr}`;
        return maskedNumber;
      }

      // Ultimate fallback when no wire withdrawal recipient information exists
      return 'Bank Account';
    case 'manual_withdraw_transfer':
      /*
       * MANUAL WITHDRAWAL TRANSFER RECIPIENT NAME EXTRACTION
       *
       * This handles extracting the recipient's name/bank for manual withdrawal transfers.
       * For manual withdrawals, the identifier receives the account object directly.
       *
       * DATA SOURCE HIERARCHY (in order of preference):
       * 1. owner_full_name (recipient full name - standard field for manual accounts)
       * 2. owner.full_name (nested owner full name)
       * 3. owner.{first_name, last_name} (recipient name parts)
       * 4. owner_first_name + owner_last_name (flat structure)
       * 5. bank_name (e.g., "Standard Bank", "FNB")
       * 6. name (account name)
       * 7. number (e.g., "Account ...1234")
       * 8. "Bank Account" (ultimate fallback)
       *
       * NOTE: For withdrawals, item = metadata.native_context.account (already extracted)
       */

      // PRIMARY SOURCE: Extract recipient full name directly (flat structure)
      // Expected structure: item.owner_full_name
      // Example: "John Doe" or "Company Inc"
      const manualFullName = item?.owner_full_name;
      if (manualFullName) {
        return manualFullName;
      }

      // FALLBACK 1: Extract from nested owner.full_name
      // Expected structure: item.owner.full_name
      const manualNestedFullName = item?.owner?.full_name;
      if (manualNestedFullName) {
        return manualNestedFullName;
      }

      // FALLBACK 2: Try nested owner first_name and last_name
      // Expected structure: item.owner.{first_name, last_name}
      const manualOwnerFirstName = item?.owner?.first_name;
      const manualOwnerLastName = item?.owner?.last_name;
      const manualOwnerName = manualOwnerFirstName && manualOwnerLastName
        ? `${manualOwnerFirstName} ${manualOwnerLastName}`
        : manualOwnerFirstName || manualOwnerLastName || null;

      if (manualOwnerName) {
        return manualOwnerName;
      }

      // FALLBACK 3: Try flat owner_first_name and owner_last_name
      // Expected structure: item.owner_first_name, item.owner_last_name
      const manualFirstName = item?.owner_first_name;
      const manualLastName = item?.owner_last_name;
      const manualName = manualFirstName && manualLastName
        ? `${manualFirstName} ${manualLastName}`
        : manualFirstName || manualLastName || null;

      if (manualName) {
        return manualName;
      }

      // FALLBACK 4: Use bank name
      // Expected structure: item.bank_name
      // Example: "Standard Bank" or "FNB"
      const manualBankName = item?.bank_name;
      if (manualBankName) {
        return manualBankName;
      }

      // FALLBACK 5: Use account name
      // Expected structure: item.name
      const manualAccountName = item?.name;
      if (manualAccountName) {
        return manualAccountName;
      }

      // FALLBACK 6: Use account number with masked format
      // Expected structure: item.number
      // Example: "1234567890" -> "Account ...7890"
      const manualAccountNumber = item?.number;
      if (manualAccountNumber) {
        const numberStr = manualAccountNumber.toString();
        const maskedNumber = numberStr.length > 4
          ? `Account ...${numberStr.slice(-4)}`
          : `Account ${numberStr}`;
        return maskedNumber;
      }

      // Ultimate fallback when no manual withdrawal recipient information exists
      return 'Bank Account';
    case 'account':
    case 'email':
    case 'mobile':
    default:
      return (
        item?.identifier ?? item?.name ?? item?.email ?? item?.mobile ?? ''
      );
  }
};

const en = {
  exchanged: 'Exchanged',
  exchange_pending: 'Pending exchange of',
  exchange_failed: 'Failed to exchange',
  for: 'for',
  bought: 'Bought',
  buy_pending: 'Pending buy of',
  buy_failed: 'Failed to buy',
  with: 'with',
  sold: 'Sold',
  sell_pending: 'Pending sell of',
  sell_failed: 'Failed to sell',
  purchase_complete: 'Made a purchase',
  purchase_pending: 'Pending purchase',
  purchase_failed: 'Failed purchase',
  purchase_app_complete: 'Made an in-app purchase',
  purchase_app_pending: 'Pending in-app purchase',
  purchase_app_failed: 'Failed in-app purchase',
  purchase_pos_complete: 'Made an in-store purchase',
  purchase_pos_pending: 'Pending in-store purchase',
  purchase_pos_failed: 'Failed in-store purchase',
  purchase_online_complete: 'Made an online sale',
  purchase_online_pending: 'Pending online sale',
  purchase_online_failed: 'Failed online sale',
  sale_complete: 'Made a sale',
  sale_pending: 'Pending sale',
  sale_failed: 'Failed sale',
  sale_app_complete: 'Made an in-app sale',
  sale_app_pending: 'Pending in-app sale',
  sale_app_failed: 'Failed in-app sale',
  sale_pos_complete: 'Made an in-store sale',
  sale_pos_pending: 'Pending in-store sale',
  sale_pos_failed: 'Failed in-store sale',
  sale_online_complete: 'Made an online sale',
  sale_online_pending: 'Pending online sale',
  sale_online_failed: 'Failed online sale',
  fund_complete: 'Funded account',
  fund_pending: 'Pending fund',
  fund_failed: 'Failed to fund',
  deposit_complete: 'Made a deposit',
  deposit_pending: 'Pending deposit',
  deposit_failed: 'Failed deposit',
  deposit_manual_complete: 'Made a deposit',
  deposit_manual_pending: 'Pending deposit',
  deposit_manual_failed: 'Failed deposit',
  receive_deposit_manual_complete: 'Made a deposit',
  receive_deposit_manual_pending: 'Pending deposit',
  receive_deposit_manual_failed: 'Failed deposit',
  withdraw_transfer_complete: 'Bank withdrawal to',
  withdraw_transfer_pending: 'Processing bank withdrawal to',
  withdraw_transfer_failed: 'Failed bank withdrawal to',
  send_deposit_manual_complete: 'Deposit processed for',
  send_deposit_manual_pending: 'Processing deposit for',
  send_deposit_manual_failed: 'Deposit failed for',
  deposit_ach_complete: 'Made an ACH deposit',
  deposit_ach_pending: 'Pending ACH deposit',
  deposit_ach_failed: 'Failed ACH deposit',
  reward_credit_successful: 'Received a reward',
  reward_debit_successful: 'A reward was claimed',
  reward_pending: 'Pending reward',
  reward_failed: 'Failed reward',
  withdraw_successful: 'Withdrawal to ',
  withdraw_pending: 'Pending withdrawal to ',
  withdraw_failed: 'Failed withdrawal to ',
  withdraw_wire_successful: 'Wire to ',
  withdraw_wire_pending: 'Pending wire to ',
  withdraw_wire_failed: 'Failed wire to ',
  withdraw_manual_successful: 'Withdrawal to ',
  withdraw_manual_pending: 'Pending withdrawal to ',
  withdraw_manual_failed: 'Failed withdrawal to ',
  hotwallet_deposit_successful: 'Issued initial supply',
  hotwallet_deposit_pending: 'Pending initial supply issue',
  hotwallet_deposit_failed: 'Failed to issue initial supply',
  hotwallet_withdraw_successful: 'Withdrawal from hotwallet',
  hotwallet_withdraw_pending: 'Pending withdrawal from hotwallet',
  hotwallet_withdraw_failed: 'Failed withdrawal from hotwallet',
  receive_successful: 'Received from',
  receive_pending: 'Pending payment from',
  receive_failed: 'Failed receiving from',
  send_successful: 'Sent to',
  send_pending: 'Pending payment to',
  send_failed: 'Failed sending to',
  fee_credit_successful: 'Fee payment',
  fee_credit_pending: 'Pending fee payment',
  fee_credit_failed: 'Failed fee payment',
  fee_debit_successful: 'Fee charged',
  fee_debit_pending: 'Pending fee',
  fee_debit_failed: 'Fee failed',
  fee_received_successful: 'Fee payment',
  fee_received_pending: 'Pending fee payment',
  fee_received_failed: 'Failed fee payment',
  fee_charged_successful: 'Fee charged',
  fee_charged_pending: 'Pending fee',
  fee_charged_failed: 'Fee failed',
  transfer_debit_successful: 'Transfer to',
  transfer_debit_pending: 'Pending transfer to',
  transfer_debit_failed: 'Failed transfer to',
  transfer_credit_successful: 'Transfer from',
  transfer_credit_pending: 'Pending transfer from',
  transfer_credit_failed: 'Failed transfer from',
  tip_credit_successful: 'Received tip',
  tip_credit_pending: 'Pending tip receieve',
  tip_credit_failed: 'Failed receiving tip',
  tip_debit_successful: 'Paid tip',
  tip_debit_pending: 'Pending tip payment',
  tip_debit_failed: 'Failed tip payment',
  deposit_voucher_successful: 'Added funds using a voucher',
  deposit_voucher_pending: 'Pending funding by voucher',
  deposit_voucher_failed: 'Failed adding funds using a voucher',
  deposit_correction_successful: 'Deposit correction',
  deposit_correction_pending: 'Pending deposit correction',
  deposit_correction_failed: 'Failed deposit correction',
  withdraw_correction_successful: 'Withdrawal correction',
  withdraw_correction_pending: 'Pending withdrawal correction',
  withdraw_correction_failed: 'Failed withdrawal correction',
  top_up_credit_successful: 'Top up from',
  top_up_credit_pending: 'Pending top up from',
  top_up_credit_failed: 'Failed top up from',
  top_up_debit_successful: 'Top up to',
  top_up_debit_pending: 'Pending top up to',
  top_up_debit_failed: 'Failed top up to',
  donate_credit_successful: 'Donation from',
  donate_credit_pending: 'Pending donation from',
  donate_credit_failed: 'Failed donation from',
  donate_debit_successful: 'Donation to',
  donate_debit_pending: 'Pending donation to',
  donate_debit_failed: 'Failed donation to',
  request_credit_successful: 'Received from request to',
  request_credit_pending: 'Request to',
  request_credit_failed: 'Cancelled request to',
  request_debit_successful: 'Paid request from',
  request_debit_pending: 'Request from',
  request_debit_failed: 'Declined request from',
  deposit_teller_successful: 'Loaded money at teller',
  deposit_teller_pending: 'Pending loading money at teller',
  deposit_teller_failed: 'Failed loading money at teller',
  withdraw_teller_successful: 'Loaded balance for',
  withdraw_teller_pending: 'Pending loading balance for',
  withdraw_teller_failed: 'Failed loading balance for',
  send_refund_successful: 'Sent refund',
  send_refund_pending: 'Pending refund send',
  send_refund_failed: 'Failed refund send',
  receive_refund_successful: 'Sent refund',
  receive_refund_pending: 'Pending refund receive',
  receive_refund_failed: 'Failed refund receive',
  invoice_credit_successful: 'Received payment from invoice to',
  invoice_credit_pending: 'Pending invoice to',
  invoice_credit_failed: 'Cancelled invoice to',
  invoice_debit_successful: 'Paid invoice from',
  invoice_debit_pending: 'Pending invoice from',
  invoice_debit_failed: 'Declined invoice from',
  receive_distribution_successful: 'Received distribution',
  receive_distribution_pending: 'Pending distribution receive',
  receive_distribution_failed: 'Failed distribution receive',
  send_otp_successful: 'OTP payment',
  send_otp_pending: 'Pending OTP payment',
  send_otp_failed: 'Failed OTP payment',
};

function exchangeIdentifier(item) {
  const key = get(item, ['service_conversion', 'conversion', 'key']);
  return key
    ? ' ' + key.split(':')[0] + ' ' + en.for + ' ' + key.split(':')[1]
    : '';
}

const SubtypeCopy = {
  buy: {
    both: {
      credit: {
        Complete: en.exchanged,
        Pending: en.exchange_pending,
        Failed: en.exchange_failed,
        identifier: item => exchangeIdentifier(item),
      },
    },
    icon: 'exchange',
  },
  buy_quick: {
    both: {
      credit: {
        Complete: en.bought,
        Pending: en.buy_pending,
        Failed: en.buy_failed,
        identifier: item => exchangeIdentifier(item),
      },
    },
    icon: 'exchange',
  },
  sell: {
    both: {
      debit: {
        Complete: en.exchanged,
        Pending: en.exchange_pending,
        Failed: en.exchange_failed,
        identifier: item => exchangeIdentifier(item),
      },
    },
    icon: 'exchange',
  },
  sell_quick: {
    both: {
      debit: {
        Complete: en.sold,
        Pending: en.sell_pending,
        Failed: en.sell_failed,
        identifier: item => exchangeIdentifier(item),
      },
    },
    icon: 'exchange',
  },
  purchase: {
    both: {
      debit: {
        Complete: en.purchase_complete,
        Pending: en.purchase_pending,
        Failed: en.purchase_failed,
      },
    },
    icon: 'product',
  },
  purchase_app: {
    both: {
      debit: {
        Complete: en.purchase_app_complete,
        Pending: en.purchase_app_pending,
        Failed: en.purchase_app_failed,
      },
    },
    icon: 'product',
  },
  purchase_pos: {
    both: {
      debit: {
        Complete: en.purchase_pos_complete,
        Pending: en.purchase_pos_pending,
        Failed: en.purchase_pos_failed,
        identifier: item => ' from ' + identifierFunc(item),
      },
    },
    icon: 'product',
  },
  sale: {
    both: {
      credit: {
        Complete: en.sale_complete,
        Pending: en.sale_pending,
        Failed: en.sale_failed,
      },
    },
    icon: 'product',
  },
  sale_app: {
    both: {
      credit: {
        Complete: en.sale_app_complete,
        Pending: en.sale_app_pending,
        Failed: en.sale_app_failed,
        identifier: item => ' to ' + identifierFunc(item),
      },
    },
    icon: 'product',
  },
  sale_pos: {
    both: {
      credit: {
        Complete: en.sale_pos_complete,
        Pending: en.sale_pos_pending,
        Failed: en.sale_pos_failed,
        identifier: item => ' to ' + identifierFunc(item),
      },
    },
    icon: 'product',
  },
  sale_online: {
    both: {
      credit: {
        Complete: en.sale_online_complete,
        Pending: en.sale_online_pending,
        Failed: en.sale_online_failed,
        identifier: item => ' to ' + identifierFunc(item),
      },
    },
    icon: 'product',
  },
  fund: {
    both: {
      credit: {
        Complete: en.fund_complete,
        Pending: en.fund_pending,
        Failed: en.fund_failed,
      },
    },
    icon: 'fund',
  },
  deposit_stripe: {
    both: {
      credit: {
        Complete: en.fund_complete,
        Pending: en.fund_pending,
        Failed: en.fund_failed,
      },
    },
    icon: 'fund',
  },
  deposit: {
    both: {
      credit: {
        Complete: en.deposit_complete,
        Pending: en.deposit_pending,
        Failed: en.deposit_failed,
      },
    },
  },
  deposit_ach: {
    both: {
      credit: {
        Complete: en.deposit_ach_complete,
        Pending: en.deposit_ach_pending,
        Failed: en.deposit_ach_failed,
      },
    },
  },
  deposit_fiat: {
    both: {
      credit: {
        Complete: en.deposit_complete,
        Pending: en.deposit_pending,
        Failed: en.deposit_failed,
      },
    },
  },
  deposit_sepa: {
    /* 
     * SEPA DEPOSIT TRANSACTION DISPLAY CONFIGURATION
     * 
     * This handles the display text for SEPA deposit transactions from Bridge service.
     * 
     * TRANSACTION EXAMPLE:
     * - Subtype: "deposit_sepa" 
     * - Type: "credit" (money coming in)
     * - Display: "Received from [Sender Name]"
     * 
     * DATA FLOW:
     * 1. Transaction metadata is passed to identifier function
     * 2. identifierFunc(item, 'bridge_sepa') extracts sender name
     * 3. Final display: "Received from Michail Brynard"
     * 
     * METADATA STRUCTURE DEPENDENCY:
     * - Relies on metadata.native_context.account.owner.{first_name, last_name}
     * - Fallback to metadata.service_bridge.source.sender_name
     */
    both: {
      credit: {
        Complete: en.receive_successful,  // "Received from"
        Pending: en.receive_pending,     // "Pending payment from"  
        Failed: en.receive_failed,       // "Failed receiving from"
        identifier: item => ' ' + identifierFunc(item, 'bridge_sepa'),
      },
    },
  },
  deposit_ach_push: {
    /* 
     * ACH PUSH DEPOSIT TRANSACTION DISPLAY CONFIGURATION
     * 
     * This handles the display text for ACH push deposit transactions from Bridge service.
     * 
     * TRANSACTION EXAMPLE:
     * - Subtype: "deposit_ach_push" 
     * - Type: "credit" (money coming in)
     * - Display: "Received from [Sender Name]"
     * 
     * DATA FLOW:
     * 1. Transaction metadata is passed to identifier function
     * 2. identifierFunc(item, 'bridge_ach_push') extracts sender name
     * 3. Final display: "Received from Helghardt Avenant"
     * 
     * METADATA STRUCTURE DEPENDENCY:
     * - Relies on metadata.native_context.account.owner.full_name
     * - Fallback to metadata.native_context.account.user.{first_name, last_name}
     * - Fallback to metadata.service_bridge.source.sender_name
     */
    both: {
      credit: {
        Complete: en.receive_successful,  // "Received from"
        Pending: en.receive_pending,     // "Pending payment from"  
        Failed: en.receive_failed,       // "Failed receiving from"
        identifier: item => ' ' + identifierFunc(item, 'bridge_ach_push'),
      },
    },
  },
  withdraw_sepa: {
    /* 
     * SEPA WITHDRAWAL TRANSACTION DISPLAY CONFIGURATION
     * 
     * This handles the display text for SEPA withdrawal transactions to Bridge service.
     * 
     * TRANSACTION EXAMPLE:
     * - Subtype: "withdraw_sepa" 
     * - Type: "debit" (money going out)
     * - Display: "Withdrawal to [Recipient Name/Bank]"
     * 
     * DATA FLOW:
     * 1. Transaction metadata is passed to identifier function
     * 2. identifierFunc(item, 'bridge_withdraw_sepa') extracts recipient info
     * 3. Final display: "Withdrawal to Michail Brynard" or "Withdrawal to Revolut"
     * 
     * METADATA STRUCTURE DEPENDENCY:
     * - Relies on metadata.native_context.account.owner.{first_name, last_name}
     * - Fallback to metadata.native_context.account.bank_name
     */
    both: {
      debit: {
        Complete: en.withdraw_successful,  // "Withdrawal to "
        Pending: en.withdraw_pending,     // "Pending withdrawal to "  
        Failed: en.withdraw_failed,       // "Failed withdrawal to "
        identifier: item => ' ' + identifierFunc(item, 'bridge_withdraw_sepa'),
      },
    },
  },
  withdraw_ach: {
    /* 
     * ACH WITHDRAWAL TRANSACTION DISPLAY CONFIGURATION
     * 
     * This handles the display text for ACH withdrawal transactions to Bridge service.
     * 
     * TRANSACTION EXAMPLE:
     * - Subtype: "withdraw_ach" 
     * - Type: "debit" (money going out)
     * - Display: "Withdrawal to [Recipient Name/Bank]"
     * 
     * DATA FLOW:
     * 1. Transaction metadata is passed to identifier function
     * 2. identifierFunc(item, 'bridge_withdraw_ach') extracts recipient info
     * 3. Final display: "Withdrawal to John Doe" or "Withdrawal to Chase Bank"
     * 
     * METADATA STRUCTURE DEPENDENCY:
     * - Relies on metadata.native_context.account.owner.full_name
     * - Fallback to metadata.native_context.account.bank_name
     */
    both: {
      debit: {
        Complete: en.withdraw_successful,  // "Withdrawal to "
        Pending: en.withdraw_pending,     // "Pending withdrawal to "  
        Failed: en.withdraw_failed,       // "Failed withdrawal to "
        identifier: item => ' ' + identifierFunc(item, 'bridge_withdraw_ach'),
      },
    },
  },
  withdraw_wire: {
    /*
     * WIRE WITHDRAWAL TRANSACTION DISPLAY CONFIGURATION
     *
     * This handles the display text for wire withdrawal transactions.
     *
     * TRANSACTION EXAMPLE:
     * - Subtype: "withdraw_wire"
     * - Type: "debit" (money going out)
     * - Display: "Wire transfer to [Recipient Name/Bank]"
     *
     * DATA FLOW:
     * 1. Transaction metadata is passed to identifier function
     * 2. identifierFunc(item, 'bridge_withdraw_wire') extracts recipient info
     * 3. Final display: "Wire transfer to John Doe" or "Wire transfer to Chase Bank"
     *
     * METADATA STRUCTURE DEPENDENCY:
     * - Relies on metadata.native_context.account.owner.full_name
     * - Fallback to metadata.native_context.account.bank_name
     */
    both: {
      debit: {
        Complete: en.withdraw_wire_successful,  // "Wire to "
        Pending: en.withdraw_wire_pending,     // "Pending wire to "
        Failed: en.withdraw_wire_failed,       // "Failed wire to "
        identifier: item => ' ' + identifierFunc(item, 'bridge_withdraw_wire'),
      },
    },
  },
  send_otp: {
    both: {
      debit: {
        Complete: en.send_otp_successful,
        Pending: en.send_otp_pending,
        Failed: en.send_otp_failed,
        identifier: item => '',
      },
    },
  },
  deposit_manual: {
    both: {
      credit: {
        Complete: en.deposit_complete,
        Pending: en.deposit_pending,
        Failed: en.deposit_failed,
      },
    },
  },
  receive_deposit_manual: {
    both: {
      credit: {
        Complete: en.receive_deposit_manual_complete,
        Pending: en.receive_deposit_manual_pending,
        Failed: en.receive_deposit_manual_failed,
      },
    },
  },
  deposit_transfer: {
    both: {
      credit: {
        Complete: en.deposit_complete,
        Pending: en.deposit_pending,
        Failed: en.deposit_failed,
      },
    },
  },
  deposit_crypto: {
    both: {
      credit: {
        Complete: en.deposit_complete,
        Pending: en.deposit_pending,
        Failed: en.deposit_failed,
        // identifier: item => ' ' + identifierFunc(item, 'crypto', false),
      },
    },
  },
  reward: {
    both: {
      credit: {
        Complete: en.reward_credit_successful,
        Pending: en.reward_pending,
        Failed: en.reward_failed,
      },
      debit: {
        Complete: en.reward_debit_successful,
        Pending: en.reward_pending,
        Failed: en.reward_failed,
      },
    },
    icon: 'reward',
  },
  receive_reward: {
    both: {
      credit: {
        Complete: en.reward_credit_successful,
        Pending: en.reward_pending,
        Failed: en.reward_failed,
      },
    },
    icon: 'reward',
  },
  send_reward: {
    both: {
      debit: {
        Complete: en.reward_debit_successful,
        Pending: en.reward_pending,
        Failed: en.reward_failed,
      },
    },
    icon: 'reward',
  },
  withdraw: {
    both: {
      debit: {
        Complete: en.withdraw_successful,
        Pending: en.withdraw_pending,
        Failed: en.withdraw_failed,
        identifier: item => ' ' + identifierFunc(item, 'fiat', false),
      },
    },
  },
  withdraw_manual: {
    both: {
      debit: {
        Complete: en.withdraw_successful,
        Pending: en.withdraw_pending,
        Failed: en.withdraw_failed,
        identifier: item => ' ' + identifierFunc(item, 'fiat', false),
      },
    },
  },
  withdraw_transfer: {
    /*
     * MANUAL WITHDRAWAL TRANSFER TRANSACTION DISPLAY CONFIGURATION
     *
     * This handles the display text for manual withdrawal transfer transactions.
     * These are withdrawals that require manual processing (e.g., EFT, SPEI zones).
     *
     * TRANSACTION EXAMPLE:
     * - Subtype: "withdraw_transfer"
     * - Display: "Processing bank withdrawal to Standard Bank" or "Processing bank withdrawal to John Doe"
     *
     * DATA FLOW:
     * 1. Transaction metadata is passed to identifier function
     * 2. identifierFunc(item, 'manual_withdraw_transfer') extracts recipient info
     * 3. Final display: "Processing bank withdrawal to [Bank Name/Owner Name]"
     *
     * METADATA STRUCTURE DEPENDENCY:
     * - Relies on metadata.native_context.account.bank_name
     * - Fallback to metadata.native_context.account.owner_full_name
     * - Fallback to metadata.native_context.account.{owner_first_name, owner_last_name}
     */
    both: {
      debit: {
        Complete: en.withdraw_transfer_complete,
        Pending: en.withdraw_transfer_pending,
        Failed: en.withdraw_transfer_failed,
        identifier: item => ' ' + identifierFunc(item, 'manual_withdraw_transfer'),
      },
    },
  },
  send_deposit_manual: {
    both: {
      debit: {
        Complete: en.send_deposit_manual_complete,
        Pending: en.send_deposit_manual_pending,
        Failed: en.send_deposit_manual_failed,
        identifier: item => {
          if (!item) {
            return '';
          }
          const hasUserDetails =
            Boolean(item?.first_name) ||
            Boolean(item?.last_name) ||
            Boolean(item?.email) ||
            Boolean(item?.identifier);
          const identifierType = hasUserDetails ? 'email' : 'fiat';
          return ' ' + identifierFunc(item, identifierType, false);
        },
      },
    },
  },
  withdraw_crypto: {
    both: {
      debit: {
        Complete: en.withdraw_successful,
        Pending: en.withdraw_pending,
        Failed: en.withdraw_failed,
        identifier: item => ' ' + identifierFunc(item, 'crypto', false),
      },
    },
  },
  hotwallet_deposit: {
    both: {
      credit: {
        Complete: en.hotwallet_deposit_successful,
        Pending: en.hotwallet_deposit_pending,
        Failed: en.hotwallet_deposit_failed,
      },
    },
  },
  hotwallet_withdraw: {
    both: {
      debit: {
        Complete: en.hotwallet_withdraw_successful,
        Pending: en.hotwallet_withdraw_pending,
        Failed: en.hotwallet_withdraw_failed,
      },
    },
  },
  receive: {
    both: {
      credit: {
        Complete: en.receive_successful,
        Pending: en.receive_pending,
        Failed: en.receive_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  receive_crypto: {
    both: {
      credit: {
        Complete: en.receive_successful,
        Pending: en.receive_pending,
        Failed: en.receive_failed,
        identifier: item => ' ' + identifierFunc(item, 'crypto', true),
      },
    },
  },
  receive_email: {
    both: {
      credit: {
        Complete: en.receive_successful,
        Pending: en.receive_pending,
        Failed: en.receive_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  receive_payment: {
    both: {
      credit: {
        Complete: en.receive_successful,
        Pending: en.receive_pending,
        Failed: en.receive_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  receive_mobile: {
    both: {
      credit: {
        Complete: en.receive_successful,
        Pending: en.receive_pending,
        Failed: en.receive_failed,
        identifier: item => ' ' + identifierFunc(item, 'mobile'),
      },
    },
  },
  receive_mass: {
    both: {
      credit: {
        Complete: en.receive_successful,
        Pending: en.receive_pending,
        Failed: en.receive_failed,
        identifier: item => ' ' + identifierFunc(item),
      },
    },
  },
  send: {
    both: {
      debit: {
        Complete: en.send_successful,
        Pending: en.send_pending,
        Failed: en.send_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  deposit_teller: {
    both: {
      credit: {
        Complete: en.deposit_teller_successful,
        Pending: en.deposit_teller_pending,
        Failed: en.deposit_teller_failed,
        // identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  withdraw_teller: {
    both: {
      debit: {
        Complete: en.withdraw_teller_successful,
        Pending: en.withdraw_teller_pending,
        Failed: en.withdraw_teller_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  deposit_correction: {
    both: {
      credit: {
        Complete: en.deposit_correction_successful,
        Pending: en.deposit_correction_pending,
        Failed: en.deposit_correction_failed,
      },
    },
  },
  withdraw_correction: {
    both: {
      debit: {
        Complete: en.withdraw_correction_successful,
        Pending: en.withdraw_correction_pending,
        Failed: en.withdraw_correction_failed,
      },
    },
  },
  top_up: {
    both: {
      debit: {
        Complete: en.top_up_debit_successful,
        Pending: en.top_up_debit_pending,
        Failed: en.top_up_debit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
      credit: {
        Complete: en.top_up_credit_successful,
        Pending: en.top_up_credit_pending,
        Failed: en.top_up_credit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  donate: {
    both: {
      debit: {
        Complete: en.donate_debit_successful,
        Pending: en.donate_debit_pending,
        Failed: en.donate_debit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
      credit: {
        Complete: en.donate_credit_successful,
        Pending: en.donate_credit_pending,
        Failed: en.donate_credit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  // buy_credit: {
  //   both: {
  //     credit: {
  //       Complete: en.buy_credit_successful,
  //       Pending: en.buy_credit_pending,
  //       Failed: en.buy_credit_failed,
  //       identifier: item => ' ' + identifierFunc(item, 'email'),
  //     },
  //   },
  // },
  send_crypto: {
    both: {
      debit: {
        Complete: en.send_successful,
        Pending: en.send_pending,
        Failed: en.send_failed,
        identifier: item => ' ' + identifierFunc(item, 'crypto', true),
      },
    },
  },
  send_email: {
    both: {
      debit: {
        Complete: en.send_successful,
        Pending: en.send_pending,
        Failed: en.send_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  send_account: {
    both: {
      debit: {
        Complete: en.send_successful,
        Pending: en.send_pending,
        Failed: en.send_failed,
        identifier: item => ' ' + identifierFunc(item, 'account'),
      },
    },
  },
  send_refund: {
    both: {
      debit: {
        Complete: en.send_refund_successful,
        Pending: en.send_refund_pending,
        Failed: en.send_refund_failed,
      },
    },
  },
  receive_refund: {
    both: {
      debit: {
        Complete: en.receive_refund_successful,
        Pending: en.receive_refund_pending,
        Failed: en.receive_refund_failed,
      },
    },
  },
  send_mobile: {
    both: {
      debit: {
        Complete: en.send_successful,
        Pending: en.send_pending,
        Failed: en.send_failed,
        identifier: item => ' ' + identifierFunc(item, 'mobile'),
      },
    },
  },
  send_mass: {
    both: {
      debit: {
        Complete: en.send_successful,
        Pending: en.send_pending,
        Failed: en.send_failed,
        identifier: item => ' ' + identifierFunc(item),
      },
    },
  },
  fee: {
    both: {
      debit: {
        Complete: en.fee_debit_successful,
        Pending: en.fee_debit_pending,
        Failed: en.fee_debit_failed,
      },
      credit: {
        Complete: en.fee_credit_successful,
        Pending: en.fee_credit_pending,
        Failed: en.fee_credit_failed,
      },
    },
  },
  fee_received: {
    both: {
      credit: {
        Complete: en.fee_credit_successful,
        Pending: en.fee_credit_pending,
        Failed: en.fee_credit_failed,
      },
    },
  },
  fee_charged: {
    both: {
      debit: {
        Complete: en.fee_debit_successful,
        Pending: en.fee_debit_pending,
        Failed: en.fee_debit_failed,
      },
    },
  },
  transfer: {
    both: {
      debit: {
        Complete: en.transfer_debit_successful,
        Pending: en.transfer_debit_pending,
        Failed: en.transfer_debit_failed,
        identifier: item =>
          ' ' + get(item, ['rehive_context', 'credit_account']),
      },
      credit: {
        Complete: en.transfer_credit_successful,
        Pending: en.transfer_credit_pending,
        Failed: en.transfer_credit_failed,
        identifier: item =>
          ' ' + get(item, ['rehive_context', 'debit_account']),
      },
    },
  },
  receive_transfer: {
    both: {
      credit: {
        Complete: en.transfer_credit_successful,
        Pending: en.transfer_credit_pending,
        Failed: en.transfer_credit_failed,
        identifier: item =>
          ' ' + get(item, ['rehive_context', 'debit_account']),
      },
    },
  },
  receive_distribution: {
    both: {
      credit: {
        Complete: en.receive_distribution_successful,
        Pending: en.receive_distribution_pending,
        Failed: en.receive_distribution_failed,
        // identifier: item => ' ' + identifierFunc(item, 'distribution'),
      },
    },
  },
  send_transfer: {
    both: {
      debit: {
        Complete: en.transfer_debit_successful,
        Pending: en.transfer_debit_pending,
        Failed: en.transfer_debit_failed,
        identifier: item => {
          return ' ' + get(item, ['rehive_context', 'credit_account']);
        },
      },
    },
  },
  tip: {
    both: {
      debit: {
        Complete: en.tip_debit_successful,
        Pending: en.tip_debit_pending,
        Failed: en.tip_debit_failed,
        identifier: item => ' to ' + identifierFunc(item),
      },
      credit: {
        Complete: en.tip_credit_successful,
        Pending: en.tip_credit_pending,
        Failed: en.tip_credit_failed,
        identifier: item => ' from ' + identifierFunc(item),
      },
    },
  },
  request: {
    both: {
      credit: {
        Complete: en.request_credit_successful,
        Pending: en.request_credit_pending,
        Failed: en.request_credit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
      debit: {
        Complete: en.request_debit_successful,
        Pending: en.request_debit_pending,
        Failed: en.request_debit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  invoice: {
    both: {
      credit: {
        Complete: en.invoice_credit_successful,
        Pending: en.invoice_credit_pending,
        Failed: en.invoice_credit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
      debit: {
        Complete: en.invoice_debit_successful,
        Pending: en.invoice_debit_pending,
        Failed: en.invoice_debit_failed,
        identifier: item => ' ' + identifierFunc(item, 'email'),
      },
    },
  },
  default: {
    both: {
      credit: {
        Complete: en.receive_successful,
        Pending: en.receive_pending,
        Failed: en.receive_failed,
        label: 'Sender',
        identifier: item => identifierFunc(item),
      },
      debit: {
        Complete: en.send_successful,
        Pending: en.send_pending,
        Failed: en.send_failed,
        label: 'Recipient',
        identifier: item => identifierFunc(item),
      },
    },
  },
};

/**
 * Generate dynamic SubtypeCopy configuration for custom withdraw subtypes
 * @param {string} subtype - The custom withdraw subtype (e.g., 'withdraw_ach')
 * @param {object} config - Optional configuration for custom labels
 * @param {boolean} isManualProcessing - Whether this is a manual processing subtype
 * @returns {object} SubtypeCopy configuration object
 */
export function generateWithdrawSubtypeConfig(subtype, config = {}, isManualProcessing = false) {
  // Default to withdraw_manual behavior if no custom config provided
  const defaultLabels = {
    complete: config.completeLabel || (isManualProcessing ? 'Bank withdrawal to' : 'Withdrawal to '),
    pending: config.pendingLabel || (isManualProcessing ? 'Processing bank withdrawal to' : 'Pending withdrawal to '),
    failed: config.failedLabel || (isManualProcessing ? 'Failed bank withdrawal to' : 'Failed withdrawal to '),
  };

  // Use manual_withdraw_transfer identifier type for manual processing to get bank account display
  const identifierType = isManualProcessing ? 'manual_withdraw_transfer' : 'fiat';

  return {
    both: {
      debit: {
        Complete: defaultLabels.complete,
        Pending: defaultLabels.pending,
        Failed: defaultLabels.failed,
        identifier: item => ' ' + identifierFunc(item, identifierType, false),
      },
    },
  };
}

/**
 * Get SubtypeCopy configuration with dynamic fallback for custom withdraw subtypes
 * @param {string} subtype - The transaction subtype
 * @param {object} appConfig - App configuration containing custom subtype definitions
 * @param {object} bankConfig - Bank configuration for manual processing checks
 * @returns {object} SubtypeCopy configuration object
 */
export function getSubtypeCopyConfig(subtype, appConfig = {}, bankConfig = null) {
  // First try to get from static configuration
  if (SubtypeCopy[subtype]) {
    return SubtypeCopy[subtype];
  }

  // Check if this is a custom withdraw subtype (but not withdraw_crypto or withdraw_correction)
  if (subtype && (subtype.startsWith('withdraw_') || subtype.startsWith('send_withdraw_')) && subtype !== 'withdraw_crypto' && subtype !== 'withdraw_correction') {
    // Try to get custom configuration from app config
    const withdrawConfig = appConfig?.actions?.withdraw?.config;
    const customSubtypes = withdrawConfig?.subtypes || [];

    const customConfig = customSubtypes.find(s => s.id === subtype);
    const labels = customConfig ? {
      completeLabel: customConfig.completeLabel,
      pendingLabel: customConfig.pendingLabel,
      failedLabel: customConfig.failedLabel,
    } : {};

    // Check if this is a manual processing subtype by comparing with bankConfig
    const isManualProcessing = isManualProcessingSubtype(bankConfig, subtype);

    return generateWithdrawSubtypeConfig(subtype, labels, isManualProcessing);
  }

  // Fallback to default configuration
  return SubtypeCopy.default;
}

export default SubtypeCopy;
