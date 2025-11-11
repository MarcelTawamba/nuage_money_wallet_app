import React from 'react';
import { useSelector } from 'react-redux';
import { useHistory } from 'react-router-dom';
import { makeStyles } from '@material-ui/core/styles';
import { View } from 'components/layout/View';
import Text from 'components/outputs/Text';
import PrivacyText from 'components/outputs/PrivacyText';
import Card from 'components/card/Card';
import { walletsSelector, conversionRatesSelector } from 'screens/accounts/redux/selectors';
import { addCommas, getCurrencyCode } from '@nuage/shared/utils/general';
import Skeleton from '@material-ui/lab/Skeleton';

const useStyles = makeStyles(theme => ({
  container: {
    marginBottom: theme.spacing(2),
  },
  totalBalanceCard: {
    textAlign: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: theme.spacing(3),
  },
  viewAllCard: {
    marginTop: theme.spacing(2),
    backgroundColor: '#ffffff',
  },
}));

export default function AccountBalanceGrid() {
  const classes = useStyles();
  const history = useHistory();
  const wallets = useSelector(walletsSelector);
  const rates = useSelector(conversionRatesSelector);

  const { hasConversion } = rates;

  // Use the totalBalance from rates (same as accounts page)
  const totalBalance = rates.totalBalance
    ? parseFloat(rates.totalBalance).toFixed(rates.displayCurrency?.divisibility || 2)
    : '0.00';

  const totalBalanceString = addCommas(totalBalance) +
    (rates.displayCurrency
      ? ' ' + getCurrencyCode(rates?.displayCurrency)
      : '');

  if (wallets?.loading) {
    return (
      <div className={classes.container}>
        <Card className={classes.totalBalanceCard}>
          <Text
            style={{
              fontSize: 12,
              lineHeight: 1.4,
              paddingBottom: 8,
            }}
            variant="overline"
            id="total_available_balance"
          />
          <Skeleton variant="text" width="100%" height={32} />
        </Card>
      </div>
    );
  }

  const handleViewAllClick = () => {
    history.push('/accounts');
  };

  return (
    <div className={classes.container}>
      {hasConversion && (
        <Card className={classes.totalBalanceCard} onClick={handleViewAllClick} style={{ cursor: 'pointer' }}>
          <Text
            style={{
              fontSize: 12,
              lineHeight: 1.4,
              paddingBottom: 8,
            }}
            variant="overline"
            id="total_available_balance"
          />
          <PrivacyText
            variant={'h4'}
            color={'primary'}
            style={{ fontSize: 25, fontWeight: '600' }}>
            {totalBalanceString}
          </PrivacyText>
        </Card>
      )}
    </div>
  );
}