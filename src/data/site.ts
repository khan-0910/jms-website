// Content taken from the current jmsgroup.jp database export (Nov 2026).

export const nav = [
  { label: 'Home', href: '/' },
  { label: 'About Us', href: '/about-us/' },
  { label: 'Products', href: '/products/' },
  { label: 'Clients', href: '/clients/' },
  { label: 'Collaboration', href: '/collaboration/' },
  { label: 'Our Bankers', href: '/bankers/' },
  { label: 'Our Locations', href: '/our-locations/' },
  { label: 'Insights', href: '/insights/' },
  { label: 'Enquire', href: '/enquire/' },
];

export const stats = [
  { value: '25+', label: 'Years of experience' },
  { value: '100K', label: 'Parts & equipment' },
  { value: '600+', label: 'Happy customers' },
  { value: '7K', label: 'Ships served' },
];

// shown at the bottom of About us
export const certificates = [
  { image: '/images/2023/05/certficate-img2.jpg', name: 'Japan Marine (S) Pte Ltd, ISO 9001:2015 by DNV' },
  { image: '/images/2023/05/certficate-img4.jpg', name: 'J M Solutions Pte Ltd, ISO 9001:2015 by DNV' },
  { image: '/images/2024/06/certficate-img5.jpg', name: 'Japan Marine Solutions KK, ISO 9001:2015 by DNV' },
  { image: '/images/2023/05/certficate-img1.jpg', name: 'Japan Marine Spares Pvt Ltd, ISO 9001:2015 by DNV' },
  { image: '/images/2023/05/certficate-img3.jpg', name: 'J.M. Solutions FZE, ISO 9001:2015 by DNV' },
  { image: '/images/2025/09/certficate-img6.jpg', name: 'Japan Marine (Singapore) Pte Ltd, Singapore Association of Shipsuppliers and Services' },
];

type Contact = { label: string; value: string; href: string };
export type Office = { country: string; entities: { name?: string; address: string[]; contacts: Contact[] }[] };

const tel = (v: string) => ({ href: 'tel:' + v.replace(/[^\d+]/g, '') });
const mail = (v: string) => ({ label: 'Email', value: v, href: 'mailto:' + v });

export const offices: Office[] = [
  { country: 'Japan', entities: [{ name: 'Japan Marine Solutions K.K.', address: ['3-37-8 Higashimukojima, Sumida-ku', 'Tokyo 131-0032'], contacts: [
    { label: 'Tel', value: '+81-3-6801-6785', ...tel('+81368016785') },
    { label: 'Mobile', value: '+81-80-9700-0786', ...tel('+818097000786') },
    { label: 'Emergency', value: '+81-3-6801-6786', ...tel('+81368016786') },
    mail('sales@jmsgroup.jp'), mail('jms-tokyo@jmsgroup.jp')] }] },
  { country: 'Singapore', entities: [
    { name: 'Japan Marine (S) Pte Ltd', address: ['77 High Street, #04-05 High Street Plaza', 'Singapore 179433'], contacts: [
      { label: 'Tel', value: '+65-6338-5938', ...tel('+6563385938') },
      { label: 'Tel', value: '+65-6338-5954', ...tel('+6563385954') },
      { label: 'Emergency', value: '+65-9029-2404', ...tel('+6590292404') },
      mail('sales@jmsgroup.jp')] },
    { name: 'J M Solutions Pte Ltd', address: ['77 High Street, #04-05 High Street Plaza', 'Singapore 179433'], contacts: [
      { label: 'Tel', value: '+65-6338-5938', ...tel('+6563385938') }, mail('sales@jmsgroup.jp')] }] },
  { country: 'Korea', entities: [{ name: 'Marinehouse', address: ['7, Gogyeon 2-gil, Beomseo-eup, Ulju-gun', 'Ulsan, South Korea 44919'], contacts: [
    { label: 'Tel', value: '+82-70-4601-2004', ...tel('+827046012004') }, mail('spares@jmsgroup.kr'), mail('sales@jmsgroup.jp')] }] },
  { country: 'China', entities: [{ name: 'Japan Marine (JMS Group)', address: ['Building 6, North side of Hawaii, Sanhe City', 'Langfang City, Hebei Province, China'], contacts: [
    { label: 'Mobile', value: '+86-183-1115-6997', ...tel('+8618311156997') }, mail('jms-china@jmsgroup.jp'), mail('sales@jmsgroup.jp')] }] },
  { country: 'India — Chennai', entities: [{ name: 'Japan Marine Spares Pvt Ltd', address: ['RMM Palmgrove, 6th floor, 23/5 Dr Alagappa Rd', 'Purasaiwakkam, Chennai 600084, India'], contacts: [
    { label: 'Tel', value: '+91-44-4210-6185', ...tel('+914442106185') },
    { label: 'Mobile', value: '+91-98409-68879', ...tel('+919840968879') },
    mail('info@jmsgroup.jp'), mail('operations@jmsgroup.jp')] }] },
  { country: 'India — Mumbai', entities: [{ name: 'Japan Marine Solutions K.K.', address: ['#403, 1 Aerocity, Andheri-Kurla Rd, NIBR', 'Andheri East, Mumbai, Maharashtra 400072'], contacts: [
    { label: 'Phone', value: '+91-22-6236-0530', ...tel('+912262360530') },
    { label: 'Emergency', value: '+91-78239-14177', ...tel('+917823914177') }, mail('jms-mumbai@jmsgroup.jp')] }] },
  { country: 'Bangladesh', entities: [{ name: 'JM Solution Bangladesh', address: ['Unit A3, House 32, Road 10, Sector 06', 'Uttara, Dhaka 1230'], contacts: [
    { label: 'Tel', value: '+880-1714-028045', ...tel('+8801714028045') },
    { label: 'Mobile', value: '+880-1715-028220', ...tel('+8801715028220') }, mail('jmsbd@jmsgroup.jp')] }] },
  { country: 'UAE', entities: [{ name: 'J M Solutions FZE', address: ['#134, Sky Business Center, Dubai Festival City', 'Al Kheeran, Dubai, PO Box 39539'], contacts: [
    { label: 'Tel', value: '+971-50-720-1083', ...tel('+971507201083') }, mail('jms-me@jmsgroup.jp')] }] },
  { country: 'Greece', entities: [{ address: ['27 Vas Tsitsani Str', '12462 Haidari, Athens, Greece'], contacts: [
    { label: 'Tel', value: '+30-21-0581-9454', ...tel('+302105819454') },
    { label: 'Mobile', value: '+30-6937-820050', ...tel('+306937820050') }, mail('sales@jmsgroup.jp')] }] },
  { country: 'Türkiye', entities: [
    { name: 'JMS Group Gemi Hizmetleri Ltd. Şti.', address: ['Evliya Çelebi Mah. Genç Osman Cad. Ak İş Merkezi No:58/12', 'Tuzla, Istanbul, Türkiye'], contacts: [
      { label: 'Mobile', value: '+90-549-236-2928', ...tel('+905492362928') }, mail('sales@jmsturkiye.com'), mail('jms-turkiye@jmsgroup.jp')] },
    { name: 'Mythmar Marine', address: ['Evliya Çelebi Mh. Genç Osman Cad. No:58, Ofis 12', 'Tuzla, Istanbul, Türkiye'], contacts: [
      { label: 'Tel', value: '+90-216-392-0082', ...tel('+902163920082') }, mail('sales@mythmar.com')] }] },
  { country: 'Philippines', entities: [{ name: 'Japan Marine (JMS Group)', address: ['Makati City, Philippines'], contacts: [
    { label: 'Mobile', value: '+63-969-481-9583', ...tel('+639694819583') }, mail('jms-philippines@jmsgroup.jp')] }] },
  { country: 'Indonesia', entities: [{ name: 'Japan Marine (JMS Group)', address: ['Jl. Baloi Garden 1 Blok F No.2, Batu Selicin', 'Lubuk Baja, Batam City, Riau Islands 29444'], contacts: [
    { label: 'Mobile', value: '+62-821-7185-2667', ...tel('+6282171852667') }, mail('jms-indonesia@jmsgroup.jp')] }] },
  { country: 'Norway', entities: [{ name: 'Japan Marine (JMS Group)', address: ['Fridtjof Nansens gate', '1532 Moss, Norway'], contacts: [
    { label: 'Tel', value: '+47-923-44969', ...tel('+4792344969') }, mail('jms-eu@jmsgroup.jp')] }] },
  { country: 'Poland', entities: [{ name: 'Japan Marine (JMS Group)', address: ['Lisciasta 74D/9', '91-357 Łódź, Poland'], contacts: [
    { label: 'Mobile', value: '+48-664-057-128', ...tel('+48664057128') }, mail('jms-poland@jmsgroup.jp')] }] },
  { country: 'United Kingdom', entities: [{ name: 'Japan Marine (JMS Group)', address: ['5 Beech Manor, Aberdeen', 'Scotland, United Kingdom'], contacts: [
    { label: 'Mobile', value: '+44-7459-068595', ...tel('+447459068595') }, mail('jms-eu@jmsgroup.jp')] }] },
];

export const bankers = [
  { country: 'Japan', banks: [
    { entity: 'Japan Marine Solutions KK — Japan', bank: 'Sumitomo Mitsui Banking Corp.', branch: 'Tokyo, Japan', logo: '/images/banks/smbc.webp' },
    { entity: 'Japan Marine Solutions KK — Japan', bank: 'Resona Bank', branch: 'Tokyo, Japan', logo: '/images/2023/05/resona-bank-logo.jpg' },
  ] },
  { country: 'Singapore', banks: [
    { entity: 'Japan Marine (S) Pte Ltd — Singapore', bank: 'Standard Chartered Bank', branch: 'Battery Road Branch, Singapore', logo: '/images/2023/05/standard-bank.jpg' },
    { entity: 'J M Solutions Pte Ltd — Singapore', bank: 'DBS Bank Ltd', branch: 'MBFC Branch, Singapore', logo: '/images/2026/03/dbs-logo-1.jpg' },
  ] },
  { country: 'India', banks: [
    { entity: 'Japan Marine Spares Pvt Ltd — India', bank: 'IndusInd Bank', branch: 'Nungambakkam Branch, Chennai, India', logo: '/images/2023/05/indusland-logo-1.jpg' },
    { entity: 'Japan Marine Spares Pvt Ltd — India', bank: 'ICICI Bank', branch: 'India', logo: '/images/banks/icici.webp' },
  ] },
  { country: 'UAE', banks: [
    { entity: 'J.M. Solutions FZE — UAE', bank: 'National Bank of Fujairah', branch: 'Dubai Branch, UAE', logo: '/images/2026/03/nbf-logo.jpg' },
    { entity: 'J.M. Solutions FZE — UAE', bank: 'Mashreq Bank', branch: 'UAE', logo: '/images/banks/mashreq.webp' },
    { entity: 'J.M. Solutions FZE — UAE', bank: 'Rakbank', branch: 'UAE', logo: '/images/banks/rakbank.webp' },
  ] },
];

export const maemRange = ['Separators', 'Low pressure oil pumps & centrifugal water pumps', 'Fresh water generators', 'Self-cleaning filters', 'UV sterilizers', 'Rehardening filters', 'Steam/oil heat exchangers', 'Tank cleaners', 'Compressors (coming soon)'];

export const repairServices = ['Riding squads, afloat repairs', 'Engine repairs & component reconditioning', 'Fuel pump, injector & governor services', 'In-situ machining and laser alignment', 'Pump & auxiliary equipment repairs', 'Steel & aluminium fabrication and construction', 'Deck machinery, hydraulic & HVAC services', 'Transmission & propulsion systems', 'Turbocharger repairs', 'Boiler inspection, survey & condition assessment', 'Industrial plant maintenance', 'Automation, instrumentation & calibration', 'Motor rewinding & vibration analysis', 'Gas-free & fire-free certification', 'Accommodation refurbishment', 'Cargo tank cleaning & demucking', 'Cargo hold cleaning & painting', 'Servicing & certification of LSA, FFE & CO2 systems', 'Load testing of cargo gear and LSA', 'Thickness measurement (UTM) and NDT tests', 'Marine electronics, bridge equipment & radio survey', 'Magnetic compass calibration', 'In-water survey (IWS) and underwater repairs by class-approved divers'];

// The office list on the home page: main number, and the time zone for the local clock.
export const officeClocks = [
  { country: 'Japan', city: 'Tokyo', phone: '+81 3 6801 6785', zone: 'Asia/Tokyo' },
  { country: 'Singapore', city: 'Singapore', phone: '+65 6338 5938', zone: 'Asia/Singapore' },
  { country: 'Korea', city: 'Ulsan', phone: '+82 70 4601 2004', zone: 'Asia/Seoul' },
  { country: 'China', city: 'Langfang', phone: '+86 183 1115 6997', zone: 'Asia/Shanghai' },
  { country: 'India', city: 'Chennai', phone: '+91 44 4210 6185', zone: 'Asia/Kolkata' },
  { country: 'India', city: 'Mumbai', phone: '+91 22 6236 0530', zone: 'Asia/Kolkata' },
  { country: 'Bangladesh', city: 'Dhaka', phone: '+880 1714 028045', zone: 'Asia/Dhaka' },
  { country: 'UAE', city: 'Dubai', phone: '+971 50 720 1083', zone: 'Asia/Dubai' },
  { country: 'Greece', city: 'Athens', phone: '+30 21 0581 9454', zone: 'Europe/Athens' },
  { country: 'Türkiye', city: 'Istanbul', phone: '+90 549 236 2928', zone: 'Europe/Istanbul' },
  { country: 'Philippines', city: 'Makati', phone: '+63 969 481 9583', zone: 'Asia/Manila' },
  { country: 'Indonesia', city: 'Batam', phone: '+62 821 7185 2667', zone: 'Asia/Jakarta' },
  { country: 'Norway', city: 'Moss', phone: '+47 923 44969', zone: 'Europe/Oslo' },
  { country: 'Poland', city: 'Łódź', phone: '+48 664 057 128', zone: 'Europe/Warsaw' },
  { country: 'United Kingdom', city: 'Aberdeen', phone: '+44 7459 068595', zone: 'Europe/London' },
];
