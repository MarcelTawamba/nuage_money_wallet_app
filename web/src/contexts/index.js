import React from 'react';
import { BusinessProvider, useBusiness } from './BusinessContext';
import {
  useRehiveContext,
  useRehiveMethods,
  RehiveProvider,
} from './RehiveContext';
import { PrivacyProvider, usePrivacy } from './PrivacyContext';

function Providers(props) {
  const { children } = props;

  return (
    <RehiveProvider>
      <BusinessProvider>
        <PrivacyProvider>{children}</PrivacyProvider>
      </BusinessProvider>
    </RehiveProvider>
  );
}

export { Providers, useRehiveContext, useRehiveMethods, useBusiness, usePrivacy };
