import React, { useState, useCallback } from 'react';
import { formatAmountString } from '@nuage/shared/utils/general';
import CardLayout from 'components/card/CardLayout';
import { get } from 'lodash';
import moment from 'moment';
import context from 'components/app/context';
import { View } from 'components/layout/View';
import Text from 'components/outputs/Text';
import VoucherOutput from './VoucherOutput';
import ButtonList from 'components/lists/ButtonList';
import { updateVoucher } from '@nuage/shared/utils/rehive';
import Status from 'components/outputs/Status';
import IconButton from 'components/inputs/IconButton';
import { useTheme } from '@material-ui/core/styles';
import useMediaQuery from '@material-ui/core/useMediaQuery';

const _VoucherCard = props => {
  const {
    item,
    index,
    detailObj,
    design,
    showModal,
    hideModal,
    noCard,
    showToast,
    // loading,
    onComplete,
  } = props;
  const theme = useTheme();
  const matches = useMediaQuery(theme.breakpoints.down(480));

  const [redeeming, setRedeeming] = useState(false);
  const [loading, setLoading] = useState(false);

  const { product, order } = item;
  let voucher = product ?? item.item;

  voucher = { ...voucher, value: item.item.price };

  const redeemReward = useCallback(async () => {
    setLoading(true);
    const resp = await updateVoucher(item.id, 'redeemed');
    if (resp.status === 'success') {
      if (voucher && voucher.virtual_type === 'external') {
        showToast({
          text: 'Voucher successfully marked as redeemed',
          variant: 'success',
        });
      } else {
        showToast({
          text: 'Voucher successfully redeemed',
          variant: 'success',
        });
      }
      onComplete();
    } else {
      showToast({ text: 'Unable to redeem voucher', variant: 'error' });
    }
    setLoading(false);
  }, [item.id, onComplete, showToast, voucher]);

  const status =
    item.status === 'available' || item.status === 'purchased'
      ? 'available'
      : item.status === 'redeemed'
      ? 'redeemed'
      : item.status;

  const titleObj = {
    title: voucher ? voucher.name : '',
    titleScale: 'subtitle1',
    titleStyle: { fontWeight: 'bold' },
    onClick: item.status === 'redeemed' ? undefined : () => detailObj.showDetail(index),
    close: false, // Override CardLayout's automatic close={noCard}
    right: (
      <View ml={0.5}>
        <Status>
          {status}
        </Status>
      </View>
    ),
    customContent: (
      <View w={'100%'} mt={0.5} pl={0.5}>
        <Text
          variant="h6"
          fontWeight="bold"
          myColor="primary"
          align="left"
          style={{ marginBottom: 4 }}
        >
          {formatAmountString(voucher.value, order.currency, true)}
        </Text>
        <Text
          variant="body2"
          myColor="grey4"
          align="left"
          style={{ marginBottom: item.status === 'redeemed' ? 4 : 0 }}
        >
          Purchased {moment(get(item, ['order', 'placed'])).format('MMM DD, YYYY [at] h:mm A')}
        </Text>
        {item.status === 'redeemed' && (
          <Text
            variant="body2"
            myColor="grey4"
            align="left"
          >
            Redeemed {moment(get(item, ['updated'])).format('MMM DD, YYYY [at] h:mm A')}
          </Text>
        )}
      </View>
    ),
  };

  const actionOne = {
    id: redeeming
      ? 'confirm'
      : !noCard
      ? 'view'
      : item.status === 'redeemed'
      ? ''
      : voucher.virtual_type === 'external'
      ? 'mark_as_redeemed'
      : voucher.virtual_redemption === 'user'
      ? 'redeem'
      : '',
    onClick: () => {
      noCard
        ? redeeming
          ? redeemReward()
          : setRedeeming(true)
        : props.showModal(index);
    },
    loading,
    capitalize: true,
    color: 'primary',
    variant: !noCard ? 'outlined' : 'contained',
    size: 'small',
  };

  const actionTwo = {
    id: noCard && redeeming ? 'cancel' : '',
    capitalize: true,
    variant: 'outlined',
    color: 'secondary',
    size: 'small',
    onClick: () => (noCard && redeeming ? setRedeeming(false) : null),
    disabled: false,
  };
  // const actionsObj = { primary: actionTwo, secondary: actionTwo };
  const redeemingMessage =
    voucher && voucher.virtual_type === 'external'
      ? 'external_voucher_redeem_confirmation'
      : 'voucher_redeem_confirmation';

  const contentObj = {
    onClick: item.status === 'redeemed' ? undefined : () => showModal(index),
    disabled: item.status === 'redeemed',
    noPadding: false,
    content: (
      <View w={'100%'}>
        {noCard && (
          <View w={'100%'} style={{ minHeight: 'auto', display: 'flex', flexDirection: 'column' }}>
            <VoucherOutput item={item} small={redeeming} />
            {redeeming && (
              <View
                w={'100%'}
                aI={'center'}
                jC={'center'}
                p={2}
                mt={2}>
                <Text align={'center'} id={redeemingMessage} />
              </View>
            )}
          </View>
        )}
        {!noCard && (
          <View
            w={'100%'}
            jC={'flex-end'}
            fD={'row'}
            aI={'center'}
            pt={0}
            pb={1}
            ph={0.5}>
            {item.status !== 'redeemed' && (
              <ButtonList items={[actionTwo, actionOne]} />
            )}
          </View>
        )}
      </View>
    ),
  };

  const cardObj = {
    titleObj,
    // actionsObj,
    contentObj,
    design: { ...design.wallets, noBorder: false },
    borderColor: "#EFEFEF",
    style: { 
      border: '1px solid #EFEFEF', 
      backgroundColor: item.status === 'redeemed' ? '#F8F9FA' : 'transparent',
      opacity: item.status === 'redeemed' ? 0.85 : 1,
    },
  };

  return (
    <CardLayout
      noCard={noCard}
      className="card"
      key={index}
      {...cardObj}
    />
  );
};

const VoucherCard = context(_VoucherCard);

export { VoucherCard };
