import React, { useState } from 'react';
import { View } from 'components/layout/View';
import { Formik, Form } from 'formik';
import PageButtons from 'components/layout/page/PageButtons';
import PageContent from 'components/layout/page/PageContent';
import { BalanceCard } from 'components/cards';
import { createConversion } from '@nuage/shared/utils/rehive';
import { useConversion } from 'util/rates';
import { formatAmountString, toDivisibility } from '@nuage/shared/utils/general';
import AmountInput from 'screens/accounts/components/AmountInput';
import Text from 'components/outputs/Text';
import { getFees } from 'util/fees';

export default function BuyForm(props) {
  const {
    sellingCurrency,
    currency,
    services,
    rates,
    onContinue,
    tier,
    tierFees,
    accountFees,
    groupFees,
  } = props;

  const [loading, setLoading] = useState(false);

  function handleSubmit(formikProps) {
    setLoading(true);

    const {
      values: { baseAmount },
    } = formikProps;

    createConversion({
      to_amount: toDivisibility(baseAmount, currency?.currency?.divisibility),
      debit_account: sellingCurrency.account,
      credit_account: currency.account,
      key: `${sellingCurrency?.currency?.code}:${currency?.currency?.code}`,
    })
      .then(resp => {
        onContinue(resp);
      })
      .catch(() => setLoading(false));
  }

  let { convRate: sellingCurrencyConversionRate } = useConversion(
    sellingCurrency?.available_balance,
    rates,
    sellingCurrency?.currency,
  );

  const availableBalance =
    (sellingCurrency?.available_balance /
      10 ** (sellingCurrency?.currency?.divisibility ?? 2)) *
    sellingCurrencyConversionRate;

  function validate(values) {
    const { displayAmount, baseAmount = 0 } = values;
    let errors = {};

    if (!displayAmount) errors.amount = 'Amount is required';
    else if (baseAmount <= 0) errors.amount = 'Amount must be more than 0';
    // using 'baseAmount' instead of 'displayAmount', reason: when the input amount is small then
    // the display amount might become so small which might become 0 after calculating format decimal with display currency divisibility
    else if (displayAmount > availableBalance)
      errors.amount = `Available balance exceeded: ${formatAmountString(
        sellingCurrency?.available_balance,
        sellingCurrency.currency,
        true,
      )}`;

    return errors;
  }

  const fees = getFees(tierFees, '', sellingCurrency, accountFees, groupFees);

  return (
    <Formik initialValues={{ amount: '', displayAmount: '', baseAmount: '' }} validate={validate} validateOnChange={true}>
      {formikProps => (
        <Form style={{ width: '100%' }}>
          <PageContent>
            <AmountInput
              {...{
                services,
                formikProps,
                currency,
                enableMax: true,
                maxCurrency: sellingCurrency,
                convertMaxToCurrency: true,
                tier,
                subtype: 'buy',
                fees,
                accountFees,
                groupFees,
                // for buy flow -> sell currency max amount needs to convert into buy currency if the input not in display currency
              }}
            />
            <View grid gap={0.75} style={{ marginBottom: 0, marginTop: 24 }}>
              <Text id="pay_with" />
              <BalanceCard {...{ item: sellingCurrency, rates }} />
            </View>
          </PageContent>
          <PageButtons
            layout={'vertical'}
            style={{ marginTop: 16 }}
            items={[
              {
                id: 'continue',
                capitalize: true,
                type: 'submit',
                size: 'large',
                onPress: () => handleSubmit(formikProps),
                loading: loading,
                disabled: !formikProps.isValid,
              },
            ]}
          />
        </Form>
      )}
    </Formik>
  );
}
