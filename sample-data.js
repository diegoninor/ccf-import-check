/* Fictional data for "Nordhalde Maschinenbau". All emission factors are illustrative. */
(function (root) {
  'use strict';

  var SAMPLE_CSV = [
    'row_id,site,activity_country,description,scope,category,amount,unit,ef_value,ef_unit,ef_source,ef_region,tco2e,verified,verifier,verification_standard,verification_date,note',
    '1,Ulm,Germany,Natural gas heating,1,,2400,MWh,201,kg CO2e/MWh,Illustrative national factors,DE,428.4,yes,Example Assurance (fictional),ISO 14064-3,2026-03-14,',
    '2,Ulm,Germany,Company cars diesel,1,,38000,L,2.65,kg CO2e/L,Illustrative national factors,DE,100.7,no,,,,',
    '3,Ulm,Germany,Refrigerant leakage R410A,1,,12,kg,2088,kg CO2e/kg,Illustrative gas factors,DE,25.056,no,,,,',
    '4,Brno,Czechia,Natural gas heating,1,,1150,MWh,201,kg CO2e/MWh,Illustrative national factors,CZ,231.15,no,,,,',
    '5,Brno,Czechia,Forklift diesel,1,,12000,L,3.16,kg CO2e/kg,Illustrative national factors,CZ,32.2,no,,,,',
    '6,Brno,Czechia,Company cars petrol,1,,9500,L,2.31,kg CO2e/L,Illustrative national factors,CZ,21.945,no,,,,',
    '7,Ulm,Germany,Purchased electricity,2,location-based,3200,MWh,380,kg CO2e/MWh,Illustrative grid factors,DE,1216,no,,,,',
    '8,Ulm,Germany,Purchased electricity,2,market-based,3200,MWh,120,kg CO2e/MWh,Illustrative supplier declaration,DE,384,yes,Example Assurance (fictional),ISO 14064-3,,',
    '9,Brno,Czechia,Purchased electricity,2,location-based,1800000,kWh,0.39,kg CO2e/kWh,Illustrative grid factors,EU,702,no,,,,',
    '10,Brno,Czechia,District heat,2,location-based,900,MWh,170,kg CO2e/MWh,Illustrative heat factors,CZ,153,no,,,,',
    '11,Ulm,Germany,Steel sheet from German mill,3,3.1,1850,t,1900,kg CO2e/t,Illustrative LCA database,DE,3.515,no,,,,',
    '12,Ulm,China,Iron castings from supplier,3,3.1,620,t,2100,kg CO2e/t,Illustrative LCA database,DE,1302,no,,,,',
    '13,Ulm,Germany,Ball bearings,3,3.1,95,t,2300,kg CO2e/t,Illustrative LCA database,DE,218.5,no,,,,',
    '14,Brno,Poland,Cutting fluids,3,3.1,45,t,1300,kg CO2e/t,Illustrative LCA database,Global,58.5,no,,,,',
    '15,Brno,Czechia,Electronic components,3,3.1,850000,EUR,0.45,kg CO2e/EUR,Illustrative spend factors,CZ,382.5,no,,,,',
    '16,Brno,Austria,Aluminium profiles,3,3.1,140,t,6700,kg CO2e/t,Illustrative LCA database,AT,938,no,,,,',
    '17,Ulm,Germany,CNC machining centre,3,3.2,1200000,EUR,0.35,kg CO2e/EUR,Illustrative spend factors,DE,420,no,,,,',
    '18,Ulm,Germany,Upstream emissions of electricity,3,3.3,3200,MWh,55,kg CO2e/MWh,Illustrative grid factors,DE,176,no,,,,',
    '19,Brno,Czechia,Upstream emissions of electricity,3,3.3,1800,MWh,62,kg CO2e/MWh,Illustrative grid factors,CZ,111.6,no,,,,',
    '20,Ulm,Germany,Inbound road freight,3,3.4,850000,tkm,0.105,kg CO2e/tkm,Illustrative transport factors,DE,89.25,no,,,,',
    '21,Brno,Czechia,Inbound road freight,3,3.4,410000,tkm,0.105,kg CO2e/tkm,Illustrative transport factors,CZ,43.05,no,,,,',
    '22,Ulm,Germany,Metal scrap recycling,3,3.5,120,t,21,kg CO2e/t,Illustrative waste factors,DE,2520,no,,,,',
    '23,Brno,Czechia,Mixed commercial waste,3,3.5,65,t,450,kg CO2e/t,Illustrative waste factors,CZ,29.25,no,,,,',
    '24,Ulm,Germany,Business flights,3,3.6,186000,pkm,0.15,kg CO2e/pkm,Illustrative transport factors,DE,27.9,no,,,,',
    '25,Ulm,Germany,Business flights travel agency export,3,3.6,186000,pkm,0.15,kg CO2e/pkm,Illustrative transport factors,DE,27.9,no,,,,',
    '26,Brno,Czechia,Hotel stays,3,3.6,310,night,18,kg CO2e/night,Illustrative travel factors,CZ,5.58,no,,,,',
    '27,Ulm,Germany,Employee commuting,3,3.7,1450000,pkm,0.12,kg CO2e/pkm,,DE,174,no,,,,',
    '28,Brno,Czechia,Employee commuting,3,3.7,620000,pkm,0.11,kg CO2e/pkm,Illustrative transport factors,CZ,68.2,no,,,,',
    '29,All,,Leased assets used by the company,3,3.8,,,,,,,,,,,,No leased assets outside Scope 1 and 2',
    '30,All,,Processing of sold products,3,3.10,,,,,,,,,,,,Only finished machines are sold',
    '31,Ulm,Germany,Disposal of sold machines,3,3.12,2100,t,35,kg CO2e/t,Illustrative waste factors,DE,73.5,no,,,,',
    '32,All,,Assets leased to others,3,3.13,,,,,,,,,,,,The company leases nothing to others',
    '33,All,,Franchises,3,3.14,,,,,,,,,,,,The company has no franchises',
    '34,All,,Investments,3,3.15,,,,,,,,,,,,The company holds no investments',
    '35,Brno,Czechia,Outbound freight paid by the company,3,3.4,240000,tkm,0.105,kg CO2e/tkm,Illustrative transport factors,CZ,25.2,no,,,,'
  ].join('\n') + '\n';

  if (typeof module !== 'undefined' && module.exports) module.exports = SAMPLE_CSV;
  else root.CCF_SAMPLE_CSV = SAMPLE_CSV;
})(this);
