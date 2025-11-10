import React, { useState, useEffect } from 'react';
import CardList from 'components/card/CardList';
import { VoucherCard } from './VoucherCard';
import Modal from 'components/layout/Modal';
import { useTheme } from '@material-ui/core/styles';
import useMediaQuery from '@material-ui/core/useMediaQuery';

export default function VoucherList(props) {
  const {
    vouchers,
    fetchData,
    fetchDataNext,
    index,
    indexLoading,
    currency,
    handleStateChange,
    addToCart,
    showToast,
  } = props;

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down(735), {
    noSsr: true, // Ensures consistent behavior between server and client
  }); // sm breakpoint

  const [columns, setColumns] = useState(isMobile ? 1 : 3);
  const [modalIndex, setModalIndex] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);

  // Update columns when screen size changes
  useEffect(() => {
    setColumns(isMobile ? 1 : 3);
  }, [isMobile]);
  const showModal = index => {
    setModalIndex(index);
    setModalVisible(true);
  };
  const hideModal = () => setModalVisible(false);

  const item = vouchers.items[modalIndex];

  return (
    <div style={{ display: 'flex', flexGrow: 1 }}>
      <CardList
        grid
        columns={columns}
        spacing={2}
        type="voucher"
        emptyListMessage="no_vouchers"
        data={vouchers}
        fetchData={fetchData}
        fetchNext={fetchDataNext}
        handleStateChange={handleStateChange}
        renderItem={(item, i) => (
          <VoucherCard
            handleStateChange={handleStateChange}
            showModal={showModal}
            item={item}
            key={item.id}
            index={i}
            loading={index === i && indexLoading}
            currency={currency}
            showToast={showToast}
            addToCart={addToCart}
          />
        )}
      />
      <Modal maxWidth={650} open={modalVisible} onDismiss={hideModal} close>
        <VoucherCard
          handleStateChange={handleStateChange}
          onComplete={() => {
            setModalVisible(false);
            fetchData();
          }}
          item={item}
          noCard
          hideModal={hideModal}
          index={index}
          showToast={showToast}
          loading={indexLoading}
          currency={currency}
          addToCart={addToCart}
        />
      </Modal>
    </div>
  );
}
