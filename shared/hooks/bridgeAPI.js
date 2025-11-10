import { useQuery, useMutation } from 'react-query';
import {
  createUserKYCLink,
  getBridgeCryptoDepositAddress,
  getUserVirtualAccounts,
  createUserVirtualAccount,
  getUserVirtualAccount,
  getUserCurrencies,
  getUserCurrency,
  getUserExchangeRates
} from '../utils/rehive'; // Updated import path
// TODO: Redux selectors are web-specific. Consider passing user as props or
// implementing a shared context/state management solution for cross-platform use.
// import { useSelector } from 'react-redux';
// import { authUserSelector } from 'redux/auth/selectors';
import { useState, useEffect, useRef } from 'react';

/**
 * Hook for fetching Bridge KYC/TOS link and polling for status updates
 *
 * Polling behavior:
 * - Starts at 10 seconds, progressively slows down to 60 seconds
 * - Automatically stops when both KYC and TOS are approved
 * - Stops on 400 errors (user/company not eligible)
 *
 * @param {string} redirectUrl - URL to redirect after KYC completion
 * @param {boolean} enabled - Whether polling is enabled (should be true only for Bridge service companies)
 * @param {object} options - Additional React Query options
 */
export function useKYCLink(redirectUrl, enabled = true, options = {}) {
  // TODO: Replace with shared user context or pass as props
  const user = { id: 'mockUserId', groups: [{ name: 'user' }] }; // useSelector(authUserSelector);
  const userId = user?.id;
  const isBusinessUser = user?.groups?.[0]?.name === 'business';

  // Progressive polling interval state
  const [pollingInterval, setPollingInterval] = useState(10000); // Start at 10 seconds
  const [shouldStopPolling, setShouldStopPolling] = useState(false);
  const pollCountRef = useRef(0);

  // Calculate progressive polling interval
  useEffect(() => {
    if (!enabled || shouldStopPolling) {
      return;
    }

    // Progressive slowdown logic
    const calculateNextInterval = () => {
      pollCountRef.current += 1;
      const count = pollCountRef.current;

      // Polling intervals:
      // First 10 polls: 10 seconds
      // Next 10 polls (11-20): 15 seconds
      // Next 10 polls (21-30): 20 seconds
      // Next 10 polls (31-40): 30 seconds
      // Next 10 polls (41-50): 45 seconds
      // After 50 polls: 60 seconds (1 minute)

      if (count <= 10) return 10000;       // 10 seconds
      if (count <= 20) return 15000;       // 15 seconds
      if (count <= 30) return 20000;       // 20 seconds
      if (count <= 40) return 30000;       // 30 seconds
      if (count <= 50) return 45000;       // 45 seconds
      return 60000;                        // 1 minute (max)
    };

    const interval = setInterval(() => {
      const nextInterval = calculateNextInterval();
      if (nextInterval !== pollingInterval) {
        setPollingInterval(nextInterval);
      }
    }, pollingInterval);

    return () => clearInterval(interval);
  }, [pollingInterval, enabled, shouldStopPolling]);

  // Reset poll count when component unmounts or polling is disabled
  useEffect(() => {
    if (!enabled) {
      pollCountRef.current = 0;
      setPollingInterval(10000);
    }
  }, [enabled]);

  const queryResult = useQuery(['kyc-link', userId], () => createUserKYCLink({
    redirect_uri: redirectUrl,
    ...(isBusinessUser ? { customer_type: 'business' } : {})
  }), {
    enabled: enabled && Boolean(userId) && !shouldStopPolling,
    refetchInterval: shouldStopPolling ? false : pollingInterval,
    refetchIntervalInBackground: !shouldStopPolling,
    retry: (failureCount, error) => {
      // Stop polling on 400 errors
      if (error?.status === 400) {
        setShouldStopPolling(true);
        console.error('useKYCLink: Received 400 error, stopping polling', {
          error: error?.message,
          status: error?.status
        });
        return false;
      }
      // Don't retry on 404 (endpoint doesn't exist) errors
      if (error?.status === 404) {
        return false;
      }
      return failureCount < 3;
    },
    onError: (error) => {
      // Stop polling on 400 errors
      if (error?.status === 400) {
        setShouldStopPolling(true);
        console.error('useKYCLink: Received 400 error, stopping polling', {
          error: error?.message,
          status: error?.status
        });
      } else {
        console.debug('useKYCLink: KYC API error', {
          status: error?.status,
          message: error?.message,
          enabled,
          userId
        });
      }
    },
    onSuccess: (data) => {
      // Check if both KYC and TOS are approved - stop polling if true
      const kycStatus = data?.data?.kyc?.status;
      const tosStatus = data?.data?.tos?.status;
      const isKYCApproved = kycStatus === 'approved';
      const isTOSApproved = tosStatus === 'approved';

      if (isKYCApproved && isTOSApproved) {
        // Both approved - stop polling
        if (!shouldStopPolling) {
          setShouldStopPolling(true);
          console.log('useKYCLink: Both KYC and TOS approved, stopping polling');
        }
      } else {
        // Still pending - ensure polling continues
        if (shouldStopPolling) {
          setShouldStopPolling(false);
        }
      }
    },
    ...options,
  });

  return {
    ...queryResult,
    pollingInterval,
    pollCount: pollCountRef.current,
    shouldStopPolling
  };
}

export function useBridgeCryptoDepositAddress(currencyCode, accountCurrency, chain, enabled = true, options = {}) {
  // TODO: Replace with shared user context or pass as props
  const user = { id: 'mockUserId' }; // useSelector(authUserSelector);
  const userId = user?.id;

  const queryResult = useQuery(
    ['bridge-deposit-address', userId, currencyCode, accountCurrency, chain],
    () => getBridgeCryptoDepositAddress(currencyCode, accountCurrency, chain),
    {
      enabled: enabled && Boolean(userId),
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 30 * 60 * 1000, // 30 minutes
      refetchOnWindowFocus: true,
      refetchOnMount: true,
      ...options,
    }
  );

  return queryResult;
}

// Virtual Accounts hooks
export function useUserVirtualAccounts(enabled = false, options = {}) {
  // TODO: Replace with shared user context or pass as props
  const user = { id: 'mockUserId' }; // useSelector(authUserSelector);
  const userId = user?.id;

  return useQuery(
    ['bridge-virtual-accounts', userId],
    getUserVirtualAccounts,
    {
      enabled: enabled && Boolean(userId),
      staleTime: 10 * 60 * 1000, // 10 minutes
      cacheTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false, // Don't auto-refetch
      refetchOnMount: false, // Don't auto-refetch on mount
      ...options,
    }
  );
}

export function useCreateVirtualAccount(options = {}) {
  return useMutation(
    (data) => createUserVirtualAccount(data),
    options
  );
}

export function useUserVirtualAccount(identifier, enabled = true, options = {}) {
  // TODO: Replace with shared user context or pass as props
  const user = { id: 'mockUserId' }; // useSelector(authUserSelector);
  const userId = user?.id;

  return useQuery(
    ['bridge-virtual-account', userId, identifier],
    () => getUserVirtualAccount(identifier),
    {
      enabled: enabled && Boolean(userId && identifier),
      staleTime: 5 * 60 * 1000,
      cacheTime: 30 * 60 * 1000,
      ...options,
    }
  );
}

export function useUserCurrencies(enabled = true, options = {}) {
  // TODO: Replace with shared user context or pass as props
  const user = { id: 'mockUserId' }; // useSelector(authUserSelector);
  const userId = user?.id;

  return useQuery(
    ['bridge-currencies', userId],
    getUserCurrencies,
    {
      enabled: enabled && Boolean(userId),
      staleTime: 10 * 60 * 1000,
      cacheTime: 60 * 60 * 1000,
      ...options,
    }
  );
}

export function useUserCurrency(currencyCode, enabled = true, options = {}) {
  // TODO: Replace with shared user context or pass as props
  const user = { id: 'mockUserId' }; // useSelector(authUserSelector);
  const userId = user?.id;

  return useQuery(
    ['bridge-currency', userId, currencyCode],
    () => getUserCurrency(currencyCode),
    {
      enabled: enabled && Boolean(userId && currencyCode),
      staleTime: 10 * 60 * 1000,
      cacheTime: 60 * 60 * 1000,
      ...options,
    }
  );
}

export function useUserExchangeRates(from, to, enabled = true, options = {}) {
  // TODO: Replace with shared user context or pass as props
  const user = { id: 'mockUserId' }; // useSelector(authUserSelector);
  const userId = user?.id;

  return useQuery(
    ['bridge-exchange-rates', userId, from, to],
    () => getUserExchangeRates(from, to),
    {
      enabled: enabled && Boolean(userId && from && to),
      staleTime: 30 * 1000, // 30 seconds - exchange rates change frequently
      cacheTime: 10 * 60 * 1000, // 10 minutes
      refetchInterval: 30 * 1000, // Refetch every 30 seconds when component is active
      ...options,
    }
  );
}
