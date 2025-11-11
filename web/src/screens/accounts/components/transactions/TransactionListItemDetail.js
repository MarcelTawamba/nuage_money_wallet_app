import React, { useEffect, useState } from 'react';
import { get } from 'lodash';
import { View } from 'components/layout/View';
import { Button } from 'components/inputs/Button';
import OutputList from 'components/lists/OutputList';
import { formatAmountString, renderRate } from 'util/rates';
import Text from 'components/outputs/Text';
import makeStyles from '@material-ui/styles/makeStyles';
import TransactionListDetails from './TransactionListCryptoDetails';
import { getCampaign, getTransactionMessages } from '@nuage/shared/utils/rehive';
import Spinner from 'components/outputs/Spinner';
import ErrorOutput from 'components/outputs/Error';
import Status from 'components/outputs/Status';
import CampaignCard from 'screens/rewards/components/CampaignCard';
import { useHistory } from 'react-router-dom';
import { useToast } from 'components/contexts/ToastContext';
import QuickActionConfig from '../../config/quickActions';
import { useTheme } from '@material-ui/core';
import { useQuery } from 'react-query';
import moment from 'moment';
import Icon from 'components/outputs/Icon';
import Hover from 'components/layout/Hover';
import { formatTime } from '@nuage/shared/utils/general';
import PrivacyText from 'components/outputs/PrivacyText';
import { getEffectiveStatus } from 'screens/accounts/util/transactions';
import { useSelector } from 'react-redux';
import { configSettingsSelector } from 'redux/rehive/selectors';
import { isManualProcessingSubtype } from 'util/bankConfig';

const config = {
  send: {
    amountLabel: 'Amount sent',
    feeLabel: 'Service fee',
    totalLabel: 'Total transaction amount',
  },
  withdraw: {
    amountLabel: 'Withdrawal amount',
    feeLabel: 'Withdrawal fee',
    totalLabel: 'Total transaction amount',
  },
  buy: {
    amountLabel: 'Bought',
    feeLabel: 'Buy fee',
    totalLabel: 'Total transaction amount',
  },
  sell: {
    amountLabel: 'Sold',
    feeLabel: 'Sell fee',
    totalLabel: 'Total transaction amount',
  },
  default: {
    amountLabel: 'Amount',
    feeLabel: 'Service fee',
    totalLabel: 'Total amount',
  },
};

const messageColorConfig = {
  info: { icon: 'infoOutline', color: '#4C83FF' }, // object key is same as API] message data `level` value
  warning: { icon: 'warningOutline', color: '#F0975C' },
  error: { icon: 'errorOutline', color: '#FF4C6F' },
};

function TransactionListItemDetail(props) {
  const { open, item, rates, convRate, currency, services, profile, refresh } =
    props;

  const classes = useStyles();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loadingAction, setLoadingAction] = useState();
  const [actionContentVisible, setActionContentVisible] = useState();
  const history = useHistory();
  const { showToast } = useToast();
  const theme = useTheme();
  const isRtl = theme.direction === 'rtl';
  const settingsConfig = useSelector(configSettingsSelector);
  const bankConfig = settingsConfig?.bank;

  const mainTransaction = item; // = getMainTransaction(item);
  const {
    id,
    amount,
    total_amount,
    fee,
    balance,
    metadata,
    note,
    subtype,
    description,
    status,
    partner,
    tx_type,
  } = mainTransaction;

  // Get the effective status considering manual withdrawal metadata
  const effectiveStatus = getEffectiveStatus(mainTransaction, bankConfig);
  // if (open) console.log('mainTransaction', mainTransaction);
  const campaignId = get(metadata, ['service_reward', 'campaign_id']);
  const hasReward = Boolean(campaignId);
  const isRequest = subtype === 'request';
  const order = get(metadata, ['service_product', 'order']);
  const hasOrder = Boolean(order);
  const hideEmail = Boolean(
    metadata && (metadata.service_reward || metadata.service_crypto),
  );

  const { data: transactionMessages } = useQuery(
    ['transaction', 'messages', id],
    () => getTransactionMessages(id),
    {
      enabled: open && effectiveStatus !== 'Pending',
      staleTime: 300 * 1000,
    },
  );

  useEffect(() => {
    async function fetchData() {
      const resp = await getCampaign(campaignId);
      if (resp.status === 'success') {
        setData(resp.data);
      } else {
        setError(resp.message);
      }
      setLoading(false);
    }
    if (open && hasReward) {
      fetchData();
    }
  }, [hasReward, campaignId, open]);

  if (!open) {
    return null;
  }

  const horizontal = true;

  let items = [];

  let labelConfig = config[subtype];
  if (!labelConfig) {
    labelConfig = config.default;
  }

  const amountLabel = labelConfig.amountLabel;
  let amountValue = amount / 10 ** currency.divisibility;
  let amountString = '';
  let amountConvString = '';
  amountString = formatAmountString(amountValue, currency);
  if (convRate && convRate !== 1) {
    amountConvString =
      '~' + formatAmountString(amountValue * convRate, rates.displayCurrency);
  }
  items.push({
    label: amountLabel,
    value: <PrivacyText>{amountString}</PrivacyText>,
    value2: amountConvString ? <PrivacyText>{amountConvString}</PrivacyText> : '',
    horizontal,
  });

  if (fee) {
    const feeLabel = labelConfig.feeLabel;
    let feeValue = fee / 10 ** currency.divisibility;
    let feeString = '';
    let feeConvString = '';
    feeString = formatAmountString(feeValue, currency);
    if (convRate && convRate !== 1) {
      feeConvString =
        '~' + formatAmountString(feeValue * convRate, rates.displayCurrency);
    }
    items.push({
      id: 'fee_' + id,
      label: feeLabel,
      value: <PrivacyText>{feeString}</PrivacyText>,
      value2: feeConvString ? <PrivacyText>{feeConvString}</PrivacyText> : '',
      horizontal,
    });
  }

  if (amount !== total_amount) {
    const totalLabel = labelConfig.totalLabel;
    let totalValue = total_amount / 10 ** currency.divisibility;
    let totalString = '';
    let totalConvString = '';
    totalString = formatAmountString(totalValue, currency);
    if (convRate && convRate !== 1) {
      totalConvString =
        '~' + formatAmountString(totalValue * convRate, rates.displayCurrency);
    }
    items.push({
      id: 'total_' + id,
      label: totalLabel,
      value: <PrivacyText>{totalString}</PrivacyText>,
      value2: totalConvString ? <PrivacyText>{totalConvString}</PrivacyText> : '',
      horizontal,
    });
  }

  // Add secondary status for manual withdrawal transfers
  if (isManualProcessingSubtype(bankConfig, subtype)) {
    const secondaryStatus = metadata?.native_context?.secondary_status;
    if (secondaryStatus) {
      // Format the status: "processing_transfer" -> "Processing Transfer"
      const formattedStatus = secondaryStatus
        .split('_')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');

      items.push({
        id: 'sub_status',
        label: <Text id="sub_status" />,
        value: formattedStatus,
        horizontal,
      });
    }
  }

  const itemsExtra = [];

  if (subtype && subtype.match(/buy|sell/)) {
    const conversion = get(metadata, ['service_conversion', 'conversion']);
    if (conversion && conversion.rate) {
      const rateString = renderRate({
        toCurrency: conversion.to_currency,
        fromCurrency: conversion.from_currency,
        rate: conversion.rate,
      });
      itemsExtra.push({
        id: 'rate',
        label: 'Rate',
        value: rateString,
        horizontal,
      });
    }
  }

  if (balance) {
    let balanceString = '';
    let balanceValue = balance / 10 ** currency.divisibility;
    let balanceConvString = '';
    balanceString = formatAmountString(balanceValue, currency);
    if (convRate && convRate !== 1) {
      balanceConvString =
        '~' +
        formatAmountString(balanceValue * convRate, rates.displayCurrency);
    }
    itemsExtra.push({
      id: 'account_balance',
      label: 'Account balance',
      value: <PrivacyText>{balanceString}</PrivacyText>,
      value2: balanceConvString ? <PrivacyText>{balanceConvString}</PrivacyText> : '',
      horizontal,
    });
  }

  let itemsExtra2 = [];
  if (note) {
    itemsExtra2.push({
      id: 'note',
      label: 'Note',
      value: note,
      horizontal,
    });
  }

  if (partner && partner.user) {
    let partnerUser;
    if (subtype === 'send_email') {
      partnerUser =
        metadata?.service_payment_requests?.request?.requestor_identifier;
    } else if (
      subtype === 'receive_email' ||
      subtype === 'receive_payment'
    ) {
      partnerUser =
        metadata?.service_payment_requests?.request?.payer_identifier;
    }
    if (!partnerUser) partnerUser = partner?.user ?? {};

    const { email, mobile, first_name, last_name } = partnerUser;

    if (email && !hideEmail) {
      itemsExtra2.push({
        id: 'email',
        label: 'Email',
        value: email,
        horizontal,
      });
    }
    if (mobile) {
      itemsExtra2.push({
        id: 'mobile',
        label: 'Mobile',
        value: mobile,
        horizontal,
      });
    }
    if (first_name || last_name) {
      itemsExtra2.push({
        id: 'name',
        label: 'Name',
        value: first_name + (last_name ? ' ' + last_name : ''),
        horizontal,
      });
    }
  }
  if (metadata?.service_payment_requests?.request_id) {
    itemsExtra2.push({
      id: subtype === '"sale_online"' ? 'invoice_id' : 'request_id',
      label: subtype === '"sale_online"' ? 'Invoice ID' : 'Request ID',
      value: metadata?.service_payment_requests?.request_id,
      horizontal,
      // newTab:true, localLink: ''
    });
  }
  if (metadata?.send_context) {
    Object.keys(metadata?.send_context).forEach(itemKey => {
      itemsExtra2.push({
        id: itemKey,
        label: metadata?.send_context[itemKey]?.label ?? itemKey,
        value: metadata?.send_context[itemKey]?.value,
        horizontal,
      });
    });
  }

  /*
   * MANUAL TRANSFER BANK ACCOUNT DETAILS
   *
   * This section adds bank account details for manual withdrawal/deposit transfers.
   * Data is extracted from metadata.native_context.account for the configured
   * manual processing subtypes.
   */
  if (isManualProcessingSubtype(bankConfig, subtype)) {
    const manualTransferDetails = [];
    const account = metadata?.native_context?.account ||
                   metadata?.native_context?.external_withdrawal?.destination_account;

    if (account) {
      // Recipient/Account holder information
      const holderFullName = account?.owner_full_name || account?.owner?.full_name;
      const holderFirstName = account?.owner?.first_name || account?.owner_first_name;
      const holderLastName = account?.owner?.last_name || account?.owner_last_name;

      const holderName = holderFullName ||
                        (holderFirstName && holderLastName
                          ? `${holderFirstName} ${holderLastName}`
                          : holderFirstName || holderLastName || null);

      if (holderName) {
        manualTransferDetails.push({
          id: 'account_holder',
          label: tx_type === 'debit' ? 'Recipient' : 'Sender',
          value: holderName,
          horizontal,
        });
      }

      // Bank information
      const bankName = account?.bank_name;
      if (bankName) {
        manualTransferDetails.push({
          id: 'bank_name',
          label: 'Bank Name',
          value: bankName,
          horizontal,
        });
      }

      // Account number (with masking for security)
      const accountNumber = account?.number || account?.account_number;
      if (accountNumber) {
        manualTransferDetails.push({
          id: 'account_number',
          label: 'Account Number',
          value: accountNumber.toString(),
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }

      // Routing numbers (various types)
      const routingNumber = account?.routing_number;
      const sortCode = account?.sort_code;
      const bsb = account?.bsb;
      const branchCode = account?.branch_code;

      if (routingNumber) {
        manualTransferDetails.push({
          id: 'routing_number',
          label: 'Routing Number',
          value: routingNumber,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      } else if (sortCode) {
        manualTransferDetails.push({
          id: 'sort_code',
          label: 'Sort Code',
          value: sortCode,
          horizontal,
        });
      } else if (bsb) {
        manualTransferDetails.push({
          id: 'bsb',
          label: 'BSB',
          value: bsb,
          horizontal,
        });
      } else if (branchCode) {
        manualTransferDetails.push({
          id: 'branch_code',
          label: 'Branch Code',
          value: branchCode,
          horizontal,
        });
      }

      // International account identifiers
      const iban = account?.iban;
      const clabe = account?.clabe;
      const swift = account?.swift || account?.bic;

      if (iban) {
        manualTransferDetails.push({
          id: 'iban',
          label: 'IBAN',
          value: iban,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }

      if (clabe) {
        manualTransferDetails.push({
          id: 'clabe',
          label: 'CLABE',
          value: clabe,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }

      if (swift) {
        manualTransferDetails.push({
          id: 'swift',
          label: 'SWIFT/BIC',
          value: swift,
          horizontal,
        });
      }

      // Account type
      const accountType = account?.type || account?.account_type;
      if (accountType) {
        const typeDisplay = accountType === 'checking' ? 'Checking' :
                           accountType === 'savings' ? 'Savings' :
                           accountType === 'current' ? 'Current' :
                           accountType.charAt(0).toUpperCase() + accountType.slice(1);
        manualTransferDetails.push({
          id: 'account_type',
          label: 'Account Type',
          value: typeDisplay,
          horizontal,
        });
      }

      // Bank currency
      const bankCurrency = account?.bank_currency || account?.currency;
      if (bankCurrency) {
        manualTransferDetails.push({
          id: 'bank_currency',
          label: 'Bank Currency',
          value: bankCurrency.toUpperCase(),
          horizontal,
        });
      }
    }

    // Add manual transfer details to the transaction details
    if (manualTransferDetails.length > 0) {
      itemsExtra2.push(...manualTransferDetails);
    }
  }

  /*
   * ENHANCED TRANSACTION DETAILS FOR BRIDGE DEPOSITS & WITHDRAWALS
   * 
   * This section adds professional fintech transaction details for SEPA and ACH transactions.
   * Currently using direct metadata access since the backend hasn't yet conformed to
   * the standard native_context.display_details pattern.
   * 
   * TODO: Migrate to native_context.display_details when backend implements this standard:
   * - metadata.native_context.display_details.sender_name
   * - metadata.native_context.display_details.bank_name  
   * - metadata.native_context.display_details.reference
   * - metadata.native_context.display_details.payment_method
   * 
   * CURRENT IMPLEMENTATION: Direct metadata access for immediate functionality
   */
  if (subtype === 'deposit_sepa' || subtype === 'deposit_ach_push' ||
      subtype === 'withdraw_sepa' || subtype === 'withdraw_ach' || subtype === 'withdraw_wire' ||
      subtype === 'deposit_spei' || subtype === 'withdraw_spei') {
    // Enhanced details for Bridge deposit transactions
    const bridgeDetails = [];
    
    if (subtype === 'deposit_sepa') {
      /*
       * SEPA DEPOSIT DETAILS
       * Data source: metadata.native_context.account.owner + metadata.service_bridge.source
       */
      
      // Sender Information
      const sepaOwnerFirstName = metadata?.native_context?.account?.owner?.first_name;
      const sepaOwnerLastName = metadata?.native_context?.account?.owner?.last_name;
      const sepaSenderName = metadata?.service_bridge?.source?.sender_name;
      
      const senderName = sepaOwnerFirstName && sepaOwnerLastName 
        ? `${sepaOwnerFirstName} ${sepaOwnerLastName}`
        : sepaSenderName || 'Not available';
      
      if (senderName !== 'Not available') {
        bridgeDetails.push({
          id: 'sender_name',
          label: 'Sender',
          value: senderName,
          horizontal,
        });
      }

      // Sender Bank Information
      const senderBic = metadata?.service_bridge?.source?.bic;
      const senderIban = metadata?.service_bridge?.source?.iban;
      
      if (senderBic) {
        bridgeDetails.push({
          id: 'sender_bic',
          label: 'Sender BIC',
          value: senderBic,
          horizontal,
        });
      }
      
      if (senderIban) {
        bridgeDetails.push({
          id: 'sender_iban',
          label: 'Sender IBAN',
          value: senderIban,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }

      // Payment Details
      const sepaReference = metadata?.service_bridge?.source?.reference;
      const sepaUetr = metadata?.service_bridge?.source?.uetr;
      const paymentScheme = metadata?.service_bridge?.source?.payment_scheme;
      
      if (sepaReference) {
        bridgeDetails.push({
          id: 'payment_reference',
          label: 'Reference',
          value: sepaReference,
          horizontal,
        });
      }
      
      if (paymentScheme) {
        const schemeDisplay = paymentScheme === 'sepa_instant' ? 'SEPA Instant' : 
                             paymentScheme === 'sepa' ? 'SEPA Transfer' : 
                             paymentScheme.toUpperCase();
        bridgeDetails.push({
          id: 'payment_method',
          label: 'Payment Method',
          value: schemeDisplay,
          horizontal,
        });
      }
      
      if (sepaUetr) {
        bridgeDetails.push({
          id: 'uetr',
          label: 'UETR',
          value: sepaUetr,
          horizontal,
        });
      }

    } else if (subtype === 'deposit_ach_push') {
      /*
       * ACH PUSH DEPOSIT DETAILS  
       * Data source: metadata.native_context.account + metadata.service_bridge.source
       */
      
      // Sender Information
      const achOwnerFullName = metadata?.native_context?.account?.owner?.full_name;
      const achUserFirstName = metadata?.native_context?.account?.user?.first_name;
      const achUserLastName = metadata?.native_context?.account?.user?.last_name;
      const achSenderName = metadata?.service_bridge?.source?.sender_name;
      
      const senderName = achOwnerFullName || 
                        (achUserFirstName && achUserLastName ? `${achUserFirstName} ${achUserLastName}` : achUserFirstName) ||
                        (achSenderName && !achSenderName.includes('BANK OF') && !achSenderName.includes('CHASE') ? achSenderName : null);
      
      if (senderName) {
        bridgeDetails.push({
          id: 'sender_name',
          label: 'Sender',
          value: senderName,
          horizontal,
        });
      }

      // Sender Bank Information
      const senderBankRouting = metadata?.service_bridge?.source?.sender_bank_routing_number;
      const achDescription = metadata?.service_bridge?.source?.description;
      
      if (senderBankRouting) {
        bridgeDetails.push({
          id: 'sender_routing',
          label: 'Sender Bank Routing',
          value: senderBankRouting,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }

      // Receiving Bank Information
      const receivingBankName = metadata?.native_context?.account?.bank_name;
      const receivingRoutingNumber = metadata?.native_context?.account?.routing_number;
      const receivingAccountNumber = metadata?.native_context?.account?.number;
      
      if (receivingBankName) {
        bridgeDetails.push({
          id: 'receiving_bank',
          label: 'Receiving Bank',
          value: receivingBankName,
          horizontal,
        });
      }
      
      if (receivingRoutingNumber) {
        bridgeDetails.push({
          id: 'receiving_routing',
          label: 'Receiving Routing',
          value: receivingRoutingNumber,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }
      
      if (receivingAccountNumber) {
        bridgeDetails.push({
          id: 'receiving_account',
          label: 'Receiving Account',
          value: receivingAccountNumber.toString(),
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }

      // ACH Transaction Details
      const traceNumber = metadata?.service_bridge?.source?.trace_number;
      const paymentRail = metadata?.service_bridge?.source?.payment_rail;
      
      if (traceNumber) {
        bridgeDetails.push({
          id: 'trace_number',
          label: 'Trace Number',
          value: traceNumber,
          horizontal,
        });
      }
      
      if (paymentRail) {
        const railDisplay = paymentRail === 'ach_push' ? 'ACH Push' : 
                           paymentRail === 'ach_pull' ? 'ACH Pull' :
                           paymentRail.toUpperCase().replace('_', ' ');
        bridgeDetails.push({
          id: 'payment_method',
          label: 'Payment Method',
          value: railDisplay,
          horizontal,
        });
      }
      
      if (achDescription) {
        bridgeDetails.push({
          id: 'description',
          label: 'Description',
          value: achDescription,
          horizontal,
        });
      }
    } else if (subtype === 'withdraw_sepa') {
      /*
       * SEPA WITHDRAWAL DETAILS
       * Data source: metadata.native_context.account + metadata.service_bridge
       */
      
      // Recipient Information
      const recipientFirstName = metadata?.native_context?.account?.owner?.first_name;
      const recipientLastName = metadata?.native_context?.account?.owner?.last_name;
      const recipientFullName = recipientFirstName && recipientLastName
        ? `${recipientFirstName} ${recipientLastName}`
        : recipientFirstName || recipientLastName || null;
      
      if (recipientFullName) {
        bridgeDetails.push({
          id: 'recipient_name',
          label: 'Recipient',
          value: recipientFullName,
          horizontal,
        });
      }
      
      // Recipient Bank Information
      const recipientBankName = metadata?.native_context?.account?.bank_name;
      const recipientIban = metadata?.native_context?.account?.iban;
      const recipientSwift = metadata?.native_context?.account?.swift;
      
      if (recipientBankName) {
        bridgeDetails.push({
          id: 'recipient_bank',
          label: 'Recipient Bank',
          value: recipientBankName,
          horizontal,
        });
      }
      
      if (recipientIban) {
        bridgeDetails.push({
          id: 'recipient_iban',
          label: 'Recipient IBAN',
          value: recipientIban,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }
      
      if (recipientSwift) {
        bridgeDetails.push({
          id: 'recipient_swift',
          label: 'Recipient SWIFT',
          value: recipientSwift,
          horizontal,
        });
      }
      
      // Recipient Address (if available)
      const recipientAddress = metadata?.native_context?.account?.owner?.address;
      if (recipientAddress) {
        const addressParts = [];
        if (recipientAddress.line_1) addressParts.push(recipientAddress.line_1);
        if (recipientAddress.line_2) addressParts.push(recipientAddress.line_2);
        if (recipientAddress.city) addressParts.push(recipientAddress.city);
        if (recipientAddress.postal_code) addressParts.push(recipientAddress.postal_code);
        if (recipientAddress.country) addressParts.push(recipientAddress.country);
        
        const fullAddress = addressParts.join(', ');
        if (fullAddress) {
          bridgeDetails.push({
            id: 'recipient_address',
            label: 'Recipient Address',
            value: fullAddress,
            horizontal,
          });
        }
      }
      
      // Transfer Details
      const transferId = metadata?.service_bridge?.transfer_id;
      const bankCurrency = metadata?.native_context?.account?.bank_currency;
      
      if (bankCurrency) {
        bridgeDetails.push({
          id: 'transfer_currency',
          label: 'Transfer Currency',
          value: bankCurrency,
          horizontal,
        });
      }
      
      if (transferId) {
        bridgeDetails.push({
          id: 'transfer_id',
          label: 'Transfer ID',
          value: transferId,
          horizontal,
        });
      }
      
      // Payment Method (always SEPA for this subtype)
      bridgeDetails.push({
        id: 'payment_method',
        label: 'Payment Method',
        value: 'SEPA Transfer',
        horizontal,
      });
    } else if (subtype === 'withdraw_ach') {
      /*
       * ACH WITHDRAWAL DETAILS
       * Data source: metadata.native_context.account + metadata.service_bridge
       */
      
      // Recipient Information
      const achRecipientFullName = metadata?.native_context?.account?.owner?.full_name;
      const achRecipientFirstName = metadata?.native_context?.account?.owner?.first_name;
      const achRecipientLastName = metadata?.native_context?.account?.owner?.last_name;
      
      const achRecipientName = achRecipientFullName || 
                               (achRecipientFirstName && achRecipientLastName 
                                 ? `${achRecipientFirstName} ${achRecipientLastName}`
                                 : achRecipientFirstName || achRecipientLastName || null);
      
      if (achRecipientName) {
        bridgeDetails.push({
          id: 'recipient_name',
          label: 'Recipient',
          value: achRecipientName,
          horizontal,
        });
      }
      
      // Recipient Bank Information
      const achRecipientBankName = metadata?.native_context?.account?.bank_name;
      const achRecipientRoutingNumber = metadata?.native_context?.account?.routing_number;
      const achRecipientAccountNumber = metadata?.native_context?.account?.number;
      
      if (achRecipientBankName) {
        bridgeDetails.push({
          id: 'recipient_bank',
          label: 'Recipient Bank',
          value: achRecipientBankName,
          horizontal,
        });
      }
      
      if (achRecipientRoutingNumber) {
        bridgeDetails.push({
          id: 'recipient_routing',
          label: 'Recipient Routing',
          value: achRecipientRoutingNumber,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }
      
      if (achRecipientAccountNumber) {
        bridgeDetails.push({
          id: 'recipient_account',
          label: 'Recipient Account',
          value: achRecipientAccountNumber.toString(),
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }
      
      // Recipient Address (if available)
      const achRecipientAddress = metadata?.native_context?.account?.owner?.address ||
                                  metadata?.native_context?.account?.owner?.address_text;
      
      if (achRecipientAddress) {
        let fullAchAddress = '';
        if (typeof achRecipientAddress === 'string') {
          fullAchAddress = achRecipientAddress;
        } else {
          const achAddressParts = [];
          if (achRecipientAddress.line_1) achAddressParts.push(achRecipientAddress.line_1);
          if (achRecipientAddress.line_2) achAddressParts.push(achRecipientAddress.line_2);
          if (achRecipientAddress.city) achAddressParts.push(achRecipientAddress.city);
          if (achRecipientAddress.state_code || achRecipientAddress.state_province) {
            achAddressParts.push(achRecipientAddress.state_code || achRecipientAddress.state_province);
          }
          if (achRecipientAddress.postal_code) achAddressParts.push(achRecipientAddress.postal_code);
          if (achRecipientAddress.country) achAddressParts.push(achRecipientAddress.country);
          fullAchAddress = achAddressParts.join(', ');
        }
        
        if (fullAchAddress) {
          bridgeDetails.push({
            id: 'recipient_address',
            label: 'Recipient Address',
            value: fullAchAddress,
            horizontal,
          });
        }
      }
      
      // Transfer Details
      const achTransferId = metadata?.service_bridge?.transfer_id;
      
      if (achTransferId) {
        bridgeDetails.push({
          id: 'transfer_id',
          label: 'Transfer ID',
          value: achTransferId,
          horizontal,
        });
      }
      
      // Payment Method (always ACH for this subtype)
      bridgeDetails.push({
        id: 'payment_method',
        label: 'Payment Method',
        value: 'ACH Transfer',
        horizontal,
      });
    } else if (subtype === 'withdraw_wire') {
      /*
       * WIRE WITHDRAWAL DETAILS
       * Data source: metadata.native_context.account + metadata.service_bridge
       */

      // Recipient Information
      const wireRecipientFullName = metadata?.native_context?.account?.owner?.full_name;
      const wireRecipientFirstName = metadata?.native_context?.account?.owner?.first_name;
      const wireRecipientLastName = metadata?.native_context?.account?.owner?.last_name;

      const wireRecipientName = wireRecipientFullName ||
                               (wireRecipientFirstName && wireRecipientLastName
                                 ? `${wireRecipientFirstName} ${wireRecipientLastName}`
                                 : wireRecipientFirstName || wireRecipientLastName || null);

      if (wireRecipientName) {
        bridgeDetails.push({
          id: 'recipient_name',
          label: 'Recipient',
          value: wireRecipientName,
          horizontal,
        });
      }

      // Recipient Bank Information
      const wireRecipientBankName = metadata?.native_context?.account?.bank_name;
      const wireRecipientSwift = metadata?.native_context?.account?.swift;
      const wireRecipientAccountNumber = metadata?.native_context?.account?.number;

      if (wireRecipientBankName) {
        bridgeDetails.push({
          id: 'recipient_bank',
          label: 'Recipient Bank',
          value: wireRecipientBankName,
          horizontal,
        });
      }

      if (wireRecipientSwift) {
        bridgeDetails.push({
          id: 'recipient_swift',
          label: 'Recipient SWIFT',
          value: wireRecipientSwift,
          horizontal,
        });
      }

      if (wireRecipientAccountNumber) {
        bridgeDetails.push({
          id: 'recipient_account',
          label: 'Recipient Account',
          value: wireRecipientAccountNumber.toString(),
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }

      // Recipient Address (if available)
      const wireRecipientAddress = metadata?.native_context?.account?.owner?.address ||
                                   metadata?.native_context?.account?.owner?.address_text;

      if (wireRecipientAddress) {
        let fullWireAddress = '';
        if (typeof wireRecipientAddress === 'string') {
          fullWireAddress = wireRecipientAddress;
        } else {
          const wireAddressParts = [];
          if (wireRecipientAddress.line_1) wireAddressParts.push(wireRecipientAddress.line_1);
          if (wireRecipientAddress.line_2) wireAddressParts.push(wireRecipientAddress.line_2);
          if (wireRecipientAddress.city) wireAddressParts.push(wireRecipientAddress.city);
          if (wireRecipientAddress.state_code || wireRecipientAddress.state_province) {
            wireAddressParts.push(wireRecipientAddress.state_code || wireRecipientAddress.state_province);
          }
          if (wireRecipientAddress.postal_code) wireAddressParts.push(wireRecipientAddress.postal_code);
          if (wireRecipientAddress.country) wireAddressParts.push(wireRecipientAddress.country);
          fullWireAddress = wireAddressParts.join(', ');
        }

        if (fullWireAddress) {
          bridgeDetails.push({
            id: 'recipient_address',
            label: 'Recipient Address',
            value: fullWireAddress,
            horizontal,
          });
        }
      }

      // Transfer Details
      const wireTransferId = metadata?.service_bridge?.transfer_id;
      const wireBankCurrency = metadata?.native_context?.account?.bank_currency;

      if (wireBankCurrency) {
        bridgeDetails.push({
          id: 'transfer_currency',
          label: 'Transfer Currency',
          value: wireBankCurrency,
          horizontal,
        });
      }

      if (wireTransferId) {
        bridgeDetails.push({
          id: 'transfer_id',
          label: 'Transfer ID',
          value: wireTransferId,
          horizontal,
        });
      }

      // Payment Method (always Wire for this subtype)
      bridgeDetails.push({
        id: 'payment_method',
        label: 'Payment Method',
        value: 'Wire Transfer',
        horizontal,
      });
    } else if (subtype === 'deposit_spei' || subtype === 'withdraw_spei') {
      /*
       * SPEI TRANSACTION DETAILS (both deposits and withdrawals)
       * Data source: metadata.native_context.account + metadata.service_bridge
       * SPEI is Mexico's real-time payment system using CLABE accounts
       */
      
      const isDeposit = subtype === 'deposit_spei';
      const isWithdrawal = subtype === 'withdraw_spei';
      
      // Participant Information (sender for deposits, recipient for withdrawals)
      const participantFullName = metadata?.native_context?.account?.owner?.full_name ||
                                  metadata?.native_context?.account?.owner?.company_name;
      const participantFirstName = metadata?.native_context?.account?.owner?.first_name;
      const participantLastName = metadata?.native_context?.account?.owner?.last_name;
      
      const participantName = participantFullName || 
                             (participantFirstName && participantLastName 
                               ? `${participantFirstName} ${participantLastName}`
                               : participantFirstName || participantLastName || null);
      
      if (participantName) {
        bridgeDetails.push({
          id: isDeposit ? 'sender_name' : 'recipient_name',
          label: isDeposit ? 'Sender' : 'Recipient',
          value: participantName,
          horizontal,
        });
      }
      
      // Bank Information
      const bankName = metadata?.native_context?.account?.bank_name;
      const clabe = metadata?.native_context?.account?.clabe;
      const bankCode = metadata?.native_context?.account?.bank_code;
      
      if (bankName) {
        bridgeDetails.push({
          id: isDeposit ? 'sender_bank' : 'recipient_bank',
          label: isDeposit ? 'Sender Bank' : 'Recipient Bank',
          value: bankName,
          horizontal,
        });
      }
      
      if (clabe) {
        bridgeDetails.push({
          id: isDeposit ? 'sender_clabe' : 'recipient_clabe',
          label: isDeposit ? 'Sender CLABE' : 'Recipient CLABE',
          value: clabe,
          horizontal,
          sensitive: true,
          maskMode: 'dots',
          showLastDigits: 4
        });
      }
      
      if (bankCode) {
        bridgeDetails.push({
          id: 'bank_code',
          label: 'Bank Code',
          value: bankCode,
          horizontal,
        });
      }
      
      // Participant Address (if available)
      const participantAddress = metadata?.native_context?.account?.owner?.address;
      if (participantAddress) {
        const addressParts = [];
        if (participantAddress.line_1) addressParts.push(participantAddress.line_1);
        if (participantAddress.line_2) addressParts.push(participantAddress.line_2);
        if (participantAddress.city) addressParts.push(participantAddress.city);
        if (participantAddress.state_province || participantAddress.state_code) {
          addressParts.push(participantAddress.state_province || participantAddress.state_code);
        }
        if (participantAddress.postal_code) addressParts.push(participantAddress.postal_code);
        if (participantAddress.country) addressParts.push(participantAddress.country);
        
        const fullAddress = addressParts.join(', ');
        if (fullAddress) {
          bridgeDetails.push({
            id: isDeposit ? 'sender_address' : 'recipient_address',
            label: isDeposit ? 'Sender Address' : 'Recipient Address',
            value: fullAddress,
            horizontal,
          });
        }
      }
      
      // Additional SPEI Details
      const accountType = metadata?.native_context?.account?._accountType;
      const bankCurrency = metadata?.native_context?.account?.bank_currency;
      
      if (bankCurrency) {
        bridgeDetails.push({
          id: 'transfer_currency',
          label: 'Transfer Currency',
          value: bankCurrency,
          horizontal,
        });
      }
      
      if (accountType && accountType !== 'bank') {
        bridgeDetails.push({
          id: 'account_type',
          label: 'Account Type',
          value: accountType.charAt(0).toUpperCase() + accountType.slice(1),
          horizontal,
        });
      }
      
      // Payment Method (always SPEI)
      bridgeDetails.push({
        id: 'payment_method',
        label: 'Payment Method',
        value: 'SPEI Transfer',
        horizontal,
      });
    }
    
    // Add Bridge details to the transaction details
    if (bridgeDetails.length > 0) {
      itemsExtra2.push(...bridgeDetails);
    }
  }

  function renderQuickActions() {
    let actions = get(
      QuickActionConfig({
        request: item,
        currency,
        setLoading: setLoadingAction,
        setActionContentVisible,
        services,
        rates,
        user: profile?.items ?? {},
        accountRef: profile?.items?.account,
        getTransactions: refresh,
        showToast,
      }),
      [subtype, 'actions'],
    );

    if (!actions) return null;

    try {
      actions = [...(actions?.[tx_type] ?? {}), ...(actions?.['both'] ?? {})];
    } catch (e) {}

    if (!actions.length) return null;

    return (
      <View
        fD={'row'}
        aI={'center'}
        mb={1}
        mt={-0.5}
        style={{ flexWrap: 'wrap' }}>
        {actions.map((x, actionIndex) => (
          <View mr={1} key={actionIndex}>
            <Button
              variant={'outlined'}
              label={x.label}
              color={'primary'}
              size={'small'}
              fontSize={'0.8rem'}
              wrapperStyle={{ minWidth: '100px' }}
              width={'100%'}
              noPadding
              thin
              onPress={x.onPress}
              disabled={Boolean(loadingAction)}
              loading={x.id && loadingAction === x.id}
            />
            {x.renderedOutput &&
              x.renderedOutput({ visible: actionContentVisible === x.id })}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View w={'100%'} pl={isRtl ? 0.5 : 3.5} pr={isRtl ? 3.5 : 0.5}>
      {renderQuickActions()}
      {isRequest && description && (
        <View fD={'row'} w={'100%'} jC={'space-between'} aI={'center'} mb={1}>
          <View fD={'column'}>
            <Text id="note" s={12} myColor={'grey4'} />
            <Text myColor={'grey4'}>{description}</Text>
          </View>
        </View>
      )}
      <View
        fD={'row'}
        w={'100%'}
        jC={'space-between'}
        aI={'center'}
        pb={1}
        mb={1}
        className={classes.transactionID}>
        <View fD={'column'}>
          <Text id="transaction_id" s={12} myColor={'grey4'} />
          <Text myColor={'grey4'}>{id}</Text>
        </View>
        <Status>{effectiveStatus}</Status>
      </View>
      {hasReward &&
        (loading ? (
          <Spinner />
        ) : error ? (
          <ErrorOutput>{error}</ErrorOutput>
        ) : (
          <div
            className={classes.card}
            onClick={() =>
              history.push(
                '/rewards/history/?id=' +
                  get(metadata, ['service_reward', 'reward_id']),
              )
            }>
            <CampaignCard item={data} returnContent />
          </div>
        ))}
      {hasOrder && (
        <div className={classes.card2}>
          <Text id="order_id_orderId" context={{ orderId: order?.id }} />
          <div className={classes.orderItems}>
            {order?.items?.length > 0 &&
              order.items.map(item => (
                <Text>
                  {isRtl
                    ? `${item.name} x ${item.quantity}`
                    : `${item.quantity} x ${item.name}`}
                </Text>
              ))}
          </div>
        </div>
      )}
      <TransactionListDetails item={mainTransaction} />
      <OutputList items={items} outputProps={{ align: 'right' }} />
      {itemsExtra.length > 0 ? (
        <div className={classes.itemsExtra}>
          <OutputList items={itemsExtra} outputProps={{ align: 'right' }} />
        </div>
      ) : null}
      {itemsExtra2.length > 0 ? (
        <div className={classes.itemsExtra}>
          <OutputList items={itemsExtra2} outputProps={{ align: 'right' }} />
        </div>
      ) : null}
      {transactionMessages?.data?.results?.length > 0 > 0 ? (
        <div style={{ marginTop: 8, width: '100%' }}>
          <Text bold id="messages" />
          {transactionMessages.data.results.map(messageItem => (
            <View key={messageItem.id} fD="row" mv={1}>
              <Text>
                <Hover
                  render={hover => (
                    <Text variant={'subtitle2'} opacity={0.87}>
                      {hover
                        ? formatTime(
                            messageItem.created,
                            'MMMM Do YYYY, h:mm:ss a',
                            profile,
                          )
                        : moment(messageItem.created).fromNow()}
                    </Text>
                  )}
                />
              </Text>
              <Text style={{ display: 'flex', alignItems: 'center' }}>
                <Icon
                  inverted
                  icon={
                    messageColorConfig?.[messageItem?.level]?.icon ?? 'info'
                  }
                  iconColor={
                    messageColorConfig?.[messageItem?.level]?.color ?? 'info'
                  }
                  size={16}
                />
                <Text style={{ marginLeft: 8 }} id={messageItem.level} />
              </Text>
              <Text>{messageItem.message}</Text>
            </View>
          ))}
        </div>
      ) : null}
    </View>
  );
}

export default TransactionListItemDetail;

const useStyles = makeStyles(theme => ({
  itemsExtra: {
    borderTop: '1px solid lightgray',
    // paddingBottom: theme.spacing(1),
    paddingTop: theme.spacing(1),
    marginTop: theme.spacing(1),
    width: '100%',
  },
  card: {
    // paddingLeft: theme.spacing(1.5),
    marginBottom: theme.spacing(1),
    width: '100%',
    borderRadius: 15,

    cursor: 'pointer',
    overflow: 'hidden',
  },
  orderItems: {
    paddingTop: theme.spacing(1),
  },
  card2: {
    padding: theme.spacing(1),
    marginBottom: theme.spacing(1),
    width: '100%',
    border: '1px solid #EFEFEF',
    borderRadius: 15,
    overflow: 'hidden',
  },
  padded: {
    paddingTop: theme.spacing(0.5),
  },
  row: {
    display: 'flex',
    flexDirection: 'row',
  },
  column: {
    paddingLeft: theme.spacing(1),
  },
  chip: {
    color: '#fafafa',
    fontSize: '14px',
    fontWeight: 500,
  },
  transactionID: {
    borderBottom: '1px solid lightgray',
  },
}));
