import type { Partner } from './types';

const files = { gst: 'gst-certificate.pdf', pan: 'pan-card.jpg', fssai: 'food-licence.pdf', cheque: 'cancelled-cheque.jpg' };

/** The businesses that own the stores. One can own several. The screens call them owners. Every number here is made up. */
export const initialPartners: Partner[] = [
  { id: 'fresh-basket', name: 'Fresh Basket Retail', kind: 'Private limited', owner: 'Anand Krishnan', email: 'anand@freshbasket.example', phone: '9845012301', gst: '29ABCDE1234F1Z5', pan: 'ABCDE1234F', fssai: '11226001000101', fssaiTill: '2027-06-30', bank: { holder: 'Fresh Basket Retail', account: '50100000001101', ifsc: 'HDFC0000001' }, files, joined: 'Jan 2026', status: 'active' },
  { id: 'rao-daily', name: 'Rao Daily Needs', kind: 'Sole owner', owner: 'Sudha Rao', email: 'sudha@raodaily.example', phone: '9845012302', gst: '29BCDEF2345G1Z4', pan: 'BCDEF2345G', fssai: '11226001000102', fssaiTill: '2027-03-14', bank: { holder: 'Rao Daily Needs', account: '50100000002202', ifsc: 'ICIC0000002' }, files, joined: 'Mar 2026', status: 'active', commission: 12 },
  { id: 'southside', name: 'Southside Provisions', kind: 'Partnership', owner: 'Mahesh Gowda', email: 'mahesh@southside.example', phone: '9845012303', gst: '29CDEFG3456H1Z3', pan: 'CDEFG3456H', fssai: '11226001000103', fssaiTill: '2027-09-20', bank: { holder: 'Southside Provisions', account: '50100000003303', ifsc: '' }, files: { ...files, cheque: undefined }, joined: 'May 2026', status: 'active' },
  { id: 'lakeview', name: 'Lakeview Supermart', kind: 'Sole owner', owner: 'Nisha Shah', email: 'nisha@lakeview.example', phone: '9845012304', gst: '29DEFGH4567J1Z2', pan: 'DEFGH4567J', fssai: '11226001000104', fssaiTill: '2027-11-30', bank: { holder: 'Lakeview Supermart', account: '50100000004404', ifsc: 'AXIS0000004' }, files, joined: 'Dec 2026', status: 'invited' },
];
