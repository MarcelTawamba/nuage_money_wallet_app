import React from 'react';
import TransactionList from 'screens/accounts/components/transactions/TransactionList';
import { useSelector } from 'react-redux';
import { conversionRatesSelector } from 'screens/accounts/redux/selectors';
import { userProfileSelector } from 'redux/rehive/selectors';
import { currentCompanyServicesSelector } from 'redux/auth/selectors';
import { View } from 'components/layout/View';
import { makeStyles } from '@material-ui/styles';

export default function CombinedTransactions(props) {
  const { history, wallets } = props;
  const classes = useStyles();

  const profile = useSelector(userProfileSelector);
  const rates = useSelector(conversionRatesSelector);
  const services = useSelector(currentCompanyServicesSelector);

  return (
    <View bC={'white'} bR={15} w={'100%'}>
      <View w={'100%'} className={classes.transactionContainer}>
        <TransactionList
          currencies={wallets}
          history={history}
          profile={profile}
          services={services}
          rates={rates}
          subtypes={[]}
          alternatingRowColors={true}
          hideHeader
          summary
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles(theme => ({
  transactionContainer: {
    // Only apply borders to transaction items, not empty state
    '& > div > div[style*="border-top"]': {
      // Target ExpansionPanel wrapper divs that have borders (actual transactions)
      borderLeft: '1px solid #EFEFEF',
      borderRight: '1px solid #EFEFEF',
      '&:first-child': {
        borderTopLeftRadius: '4px',
        borderTopRightRadius: '4px',
      },
      '&:last-of-type': {
        borderBottom: '1px solid #EFEFEF',
        borderBottomLeftRadius: '4px',
        borderBottomRightRadius: '4px',
      },
    },
  },
}));
