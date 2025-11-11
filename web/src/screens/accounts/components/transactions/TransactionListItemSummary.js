import React from 'react';
import moment from 'moment';
import { View } from 'components/layout/View';
import Text from 'components/outputs/Text';
import PrivacyText from 'components/outputs/PrivacyText';
import { formatTime } from '@nuage/shared/utils/general';
import NewIcon from 'components/outputs/NewIcon';
import TransactionIconWithChain from 'components/outputs/TransactionIconWithChain';
import Hover from 'components/layout/Hover';
import { useTheme } from '@material-ui/styles';
import { useMediaQuery, makeStyles } from '@material-ui/core';
import Spinner from 'components/outputs/Spinner';

const TransactionListItemSummary = props => {
  const {
    iconName,
    iconColor,
    color,
    text,
    date,
    amountString,
    convAmountString,
    profile,
    loading,
    image,
    // subtype,
    // status,
    // onMenuClicked,
    // setMenuAnchor,
    // loadingQuickAction,
    isOpen,
    blockchain,
  } = props;

  const theme = useTheme();
  const isRtl = theme.direction === 'rtl';
  const matches = useMediaQuery(theme.breakpoints.down('480'));
  const classes = useStyles();

  return (
    <View fD={'row'} w={'100%'} aI={'center'} ph={0.5}>
      <TransactionIconWithChain
        iconName={iconName}
        iconColor={iconColor}
        color={color}
        image={image}
        blockchain={blockchain}
        showChainOverlay={Boolean(blockchain)}
      />
      <View w={'100%'} ph={1}>
        <Text style={{ wordBreak: 'break-word' }}>{text}</Text>
        <Hover
          render={hover => (
            <Text variant={'subtitle2'} opacity={0.87}>
              {hover
                ? formatTime(date, 'MMMM Do YYYY, h:mm:ss a', profile)
                : moment(date).fromNow()}
            </Text>
          )}
        />
      </View>
      {/* {subtype === 'request' && status.toLowerCase() === 'pending' && (
        <View mr={1}>
          {loadingQuickAction ? (
            <Spinner size={20} />
          ) : (
            <IconButton
              icon="more_vert"
              inverted
              color={'primary'}
              circled={false}
              aria-label="more"
              aria-controls="long-menu"
              aria-haspopup="true"
              onPress={event => {
                event.stopPropagation();
                setMenuAnchor(event.currentTarget);
                onMenuClicked();
              }}
            />
          )}
        </View>
      )} */}
      <View aI={'center'} fD={'row'}>
        <View
          aI={'flex-end'}
          fD={'column'}
          mr={isRtl ? 0 : 1}
          ml={isRtl ? 1 : 0}>
          <PrivacyText
            width={'auto'}
            style={{ whiteSpace: matches ? 'normal' : 'nowrap' }}
            align={'right'}
            myColor={color}>
            {amountString}
          </PrivacyText>

          {convAmountString && (
            <View h={14} style={{ opacity: loading ? 0.3 : 0.8 }}>
              {loading && !convAmountString ? (
                <Spinner w={'auto'} ph={0.5} size={12} />
              ) : (
                <PrivacyText
                  width={'auto'}
                  style={{ whiteSpace: 'nowrap' }}
                  variant={'subtitle2'}>
                  {convAmountString}
                </PrivacyText>
              )}
            </View>
          )}
        </View>
        <NewIcon
          icon={isOpen ? 'remove' : 'add'}
          size={16}
          circled={false}
          color={'primary'}
          outlined
        />
      </View>
    </View>
  );
};

const useStyles = makeStyles(theme => ({}));

export default TransactionListItemSummary;
