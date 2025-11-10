#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { countries } from 'countries-list';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const outputPath = path.join(projectRoot, 'src', 'util', 'currencyCountryMap.json');

const territoryCodes = new Set([
  'AC', 'AS', 'AI', 'AQ', 'AW', 'AX', 'BM', 'BL', 'BQ', 'BV', 'CC', 'CK', 'CX', 'CW',
  'FK', 'FO', 'GF', 'GG', 'GI', 'GL', 'GP', 'GS', 'GU', 'HM', 'IM', 'IO', 'JE', 'MF',
  'MQ', 'MS', 'NC', 'PF', 'PM', 'PN', 'PR', 'RE', 'SH', 'SJ', 'SX', 'TC', 'TF', 'UM',
  'VG', 'VI', 'WF', 'YT', 'MP', 'KY'
]);

const currencyOverrides = {
  AED: 'AE',
  AFN: 'AF',
  ALL: 'AL',
  AMD: 'AM',
  ANG: 'CW',
  AOA: 'AO',
  ARS: 'AR',
  AUD: 'AU',
  AWG: 'AW',
  AZN: 'AZ',
  BAM: 'BA',
  BBD: 'BB',
  BDT: 'BD',
  BGN: 'BG',
  BHD: 'BH',
  BIF: 'BI',
  BMD: 'BM',
  BND: 'BN',
  BOB: 'BO',
  BRL: 'BR',
  BSD: 'BS',
  BTN: 'BT',
  BWP: 'BW',
  BYN: 'BY',
  BZD: 'BZ',
  CAD: 'CA',
  CDF: 'CD',
  CHF: 'CH',
  CLP: 'CL',
  CNY: 'CN',
  COP: 'CO',
  CRC: 'CR',
  CUP: 'CU',
  CVE: 'CV',
  CZK: 'CZ',
  DJF: 'DJ',
  DKK: 'DK',
  DOP: 'DO',
  DZD: 'DZ',
  EGP: 'EG',
  ERN: 'ER',
  ETB: 'ET',
  EUR: 'EU',
  FJD: 'FJ',
  FKP: 'FK',
  GBP: 'GB',
  GEL: 'GE',
  GHS: 'GH',
  GIP: 'GI',
  GMD: 'GM',
  GNF: 'GN',
  GTQ: 'GT',
  GYD: 'GY',
  HKD: 'HK',
  HNL: 'HN',
  HRK: 'HR',
  HTG: 'HT',
  HUF: 'HU',
  IDR: 'ID',
  ILS: 'IL',
  INR: 'IN',
  IQD: 'IQ',
  IRR: 'IR',
  ISK: 'IS',
  JMD: 'JM',
  JOD: 'JO',
  JPY: 'JP',
  KES: 'KE',
  KGS: 'KG',
  KHR: 'KH',
  KMF: 'KM',
  KPW: 'KP',
  KRW: 'KR',
  KWD: 'KW',
  KYD: 'KY',
  KZT: 'KZ',
  LAK: 'LA',
  LBP: 'LB',
  LKR: 'LK',
  LRD: 'LR',
  LSL: 'LS',
  LYD: 'LY',
  MAD: 'MA',
  MDL: 'MD',
  MGA: 'MG',
  MKD: 'MK',
  MMK: 'MM',
  MNT: 'MN',
  MOP: 'MO',
  MRO: 'MR',
  MRU: 'MR',
  MUR: 'MU',
  MVR: 'MV',
  MWK: 'MW',
  MXN: 'MX',
  MYR: 'MY',
  MZN: 'MZ',
  NAD: 'NA',
  NGN: 'NG',
  NIO: 'NI',
  NOK: 'NO',
  NPR: 'NP',
  NZD: 'NZ',
  OMR: 'OM',
  PAB: 'PA',
  PEN: 'PE',
  PGK: 'PG',
  PHP: 'PH',
  PKR: 'PK',
  PLN: 'PL',
  PYG: 'PY',
  QAR: 'QA',
  RON: 'RO',
  RSD: 'RS',
  RUB: 'RU',
  RWF: 'RW',
  SAR: 'SA',
  SBD: 'SB',
  SCR: 'SC',
  SDG: 'SD',
  SEK: 'SE',
  SGD: 'SG',
  SHP: 'SH',
  SLL: 'SL',
  SOS: 'SO',
  SRD: 'SR',
  SSP: 'SS',
  STD: 'ST',
  STN: 'ST',
  SVC: 'SV',
  SYP: 'SY',
  SZL: 'SZ',
  THB: 'TH',
  TJS: 'TJ',
  TMT: 'TM',
  TND: 'TN',
  TOP: 'TO',
  TRY: 'TR',
  TTD: 'TT',
  TWD: 'TW',
  TZS: 'TZ',
  UAH: 'UA',
  UGX: 'UG',
  USD: 'US',
  UYU: 'UY',
  UZS: 'UZ',
  VES: 'VE',
  VND: 'VN',
  VUV: 'VU',
  WST: 'WS',
  XAF: 'CM',
  XCD: 'AG',
  XOF: 'SN',
  XPF: 'PF',
  YER: 'YE',
  ZAR: 'ZA',
  ZMW: 'ZM',
  ZWL: 'ZW'
};

const currencyCandidates = {};

for (const [countryCode, data] of Object.entries(countries)) {
  (data.currency || []).forEach(currencyCode => {
    const upperCurrency = currencyCode.toUpperCase();
    if (!currencyCandidates[upperCurrency]) {
      currencyCandidates[upperCurrency] = new Set();
    }
    currencyCandidates[upperCurrency].add(countryCode.toUpperCase());
  });
}

const currencyCountryMap = {};

for (const [currency, candidatesSet] of Object.entries(currencyCandidates)) {
  const candidates = Array.from(candidatesSet);
  if (!candidates.length) {
    currencyCountryMap[currency] = null;
    continue;
  }

  if (currencyOverrides[currency]) {
    currencyCountryMap[currency] = currencyOverrides[currency];
    continue;
  }

  const filtered = candidates.filter(code => !territoryCodes.has(code));
  const selected = filtered[0] || candidates[0];
  currencyCountryMap[currency] = selected ?? null;
}

const sortedCurrencyMap = Object.keys(currencyCountryMap)
  .sort()
  .reduce((acc, currency) => {
    acc[currency] = currencyCountryMap[currency];
    return acc;
  }, {});

fs.writeFileSync(outputPath, `${JSON.stringify(sortedCurrencyMap, null, 2)}\n`, 'utf8');

console.log(`Currency map written to ${path.relative(projectRoot, outputPath)} (${Object.keys(sortedCurrencyMap).length} entries)`);
