import type { Customer, Staff } from './types';

const person = (id: string, name: string, roleId: string, storeIds: string[], rest: Partial<Staff> = {}): Staff => ({
  id, name, roleId, storeIds,
  email: `${name.toLowerCase().replace(/ /g, '.')}@zapkart.example`,
  phone: `98${(45010000 + id.charCodeAt(1) * 7919 + id.length * 31).toString().slice(0, 8)}`,
  status: 'active', lastSeen: 'Active now', ...rest,
});

export const initialStaff: Staff[] = [
  person('s01', 'Aarav Mehta', 'super-admin', []),
  person('s02', 'Priya Nair', 'store-manager', ['indiranagar'], { onShift: true }),
  person('s03', 'Imran Sheikh', 'packer', ['indiranagar'], { onShift: true }),
  person('s04', 'Kavya Reddy', 'stock-keeper', ['indiranagar'], { onShift: true }),
  person('s05', 'Rohan Deshpande', 'catalog-manager', []),
  person('s06', 'Meera Iyer', 'support', []),
  person('sm1', 'Kabir Sethi', 'support', [], { lastSeen: '3 min ago' }),
  person('sn2', 'Ira Chatterjee', 'support', [], { lastSeen: '1 min ago' }),
  person('s07', 'Neha Kulkarni', 'accounts', [], { lastSeen: 'Yesterday, 6:40 pm' }),
  person('s08', 'Arjun Rao', 'store-manager', ['koramangala', 'hsr'], { onShift: true }),
  person('s09', 'Vikram Shetty', 'store-manager', ['jayanagar'], { onShift: true, lastSeen: '12 min ago' }),
  person('sa1', 'Divya Menon', 'store-manager', ['whitefield'], { onShift: true, lastSeen: '4 min ago' }),
  person('sb2', 'Lakshmi Pillai', 'packer', ['indiranagar'], { onShift: true, lastSeen: '2 min ago' }),
  person('sc3', 'Sameer Joshi', 'packer', ['indiranagar'], { lastSeen: 'Yesterday, 11:20 pm' }),
  person('sd4', 'Farah Ansari', 'packer', ['koramangala'], { onShift: true, lastSeen: '1 min ago' }),
  person('se5', 'Nikhil Gowda', 'packer', ['koramangala'], { onShift: true, lastSeen: '6 min ago' }),
  person('sf6', 'Tanvi Bhat', 'packer', ['jayanagar'], { onShift: true, lastSeen: '3 min ago' }),
  person('sg7', 'Yusuf Pasha', 'packer', ['whitefield'], { onShift: true, lastSeen: '1 min ago' }),
  person('sh8', 'Ananya Das', 'stock-keeper', ['koramangala', 'hsr'], { onShift: true, lastSeen: '18 min ago' }),
  person('si9', 'Harish Kumar', 'stock-keeper', ['whitefield'], { lastSeen: '10 Dec, 8:15 pm' }),
  person('sj1', 'Ritika Shah', 'store-manager', ['hebbal'], { status: 'invited', lastSeen: 'Invited 13 Dec' }),
  person('sk2', 'Joseph Mathew', 'packer', ['hsr'], { status: 'invited', lastSeen: 'Invited 14 Dec' }),
  person('sl3', 'Pooja Verma', 'packer', ['jayanagar'], { status: 'off', lastSeen: '28 Nov, 9:05 pm' }),
  person('so1', 'Anand Krishnan', 'store-owner', ['indiranagar', 'whitefield'], { email: 'anand@freshbasket.example', phone: '9845012301', lastSeen: 'Today, 9:10 am' }),
  person('so2', 'Sudha Rao', 'store-owner', ['koramangala', 'hsr'], { email: 'sudha@raodaily.example', phone: '9845012302', lastSeen: '25 min ago' }),
  person('so3', 'Mahesh Gowda', 'store-owner', ['jayanagar'], { email: 'mahesh@southside.example', phone: '9845012303', lastSeen: 'Yesterday, 8:30 pm' }),
  person('so4', 'Nisha Shah', 'store-owner', ['hebbal'], { email: 'nisha@lakeview.example', phone: '9845012304', status: 'invited', lastSeen: 'Invited 12 Dec' }),
];

/** People you can log in as while trying the prototype. */
export const demoAccounts = ['s01', 'so2', 's02', 's08', 's03', 's04', 's05', 's06', 's07'];

const customer = (id: string, name: string, area: string, line: string, joined: string, pastOrders: number, pastSpend: number, rest: Partial<Customer> = {}): Customer => ({
  id, name, area, address: `${line}, ${area}`, joined, pastOrders, pastSpend,
  phone: `90${(36000000 + Number(id.slice(1)) * 123457).toString().slice(0, 8)}`,
  email: `${name.split(' ')[0].toLowerCase()}@mail.example`, ...rest,
});

export const initialCustomers: Customer[] = [
  customer('c01', 'Ishaan Kapoor', 'Indiranagar', 'B-204, Lakeview Residency, 12th Main', 'Mar 2026', 64, 28140),
  customer('c02', 'Sneha Patil', 'Indiranagar', '18, 4th Cross, HAL 2nd Stage', 'Jan 2026', 91, 35620),
  customer('c03', 'Rahul Banerjee', 'Indiranagar', 'Flat 3C, Palm Court, CMH Road', 'Jun 2026', 22, 9870),
  customer('c04', 'Aditi Hegde', 'Indiranagar', '77, Defence Colony, 6th Main', 'Feb 2026', 48, 21310),
  customer('c05', 'Karthik Subramaniam', 'Indiranagar', 'A-11, Green Arches, Double Road', 'Aug 2026', 17, 6240),
  customer('c06', 'Zoya Merchant', 'Koramangala', '402, Silver Oak, 6th Block', 'Mar 2026', 58, 24900),
  customer('c07', 'Devansh Jain', 'Koramangala', '4th floor, Orchid Business Park, 80 Feet Road', 'Apr 2026', 33, 15480),
  customer('c08', 'Nandini Rao', 'Koramangala', '9, 1st Cross, 4th Block', 'Jan 2026', 102, 44050),
  customer('c09', 'Faizan Qureshi', 'Koramangala', 'C-6, Maple Homes, 8th Block', 'Oct 2026', 6, 1980),
  customer('c10', 'Gayatri Murthy', 'HSR Layout', '213, 19th Main, Sector 3', 'May 2026', 27, 11230),
  customer('c11', 'Abhishek Sinha', 'HSR Layout', 'D-502, Skyline Nest, Sector 2', 'Jul 2026', 14, 5310),
  customer('c12', 'Mitali Ghosh', 'Jayanagar', '36, 9th Main, 3rd Block', 'Feb 2026', 73, 30260),
  customer('c13', 'Suresh Bhat', 'Jayanagar', '5, 33rd Cross, 4th T Block', 'Mar 2026', 41, 18720),
  customer('c14', 'Reema Kohli', 'Jayanagar', 'Flat 12, Ashoka Heights, 7th Block', 'Sep 2026', 11, 4150),
  customer('c15', 'Anirudh Varma', 'Whitefield', '17, Rose Garden Layout', 'Apr 2026', 39, 20890),
  customer('c16', 'Shalini Dsouza', 'Whitefield', 'E-1103, Cedar Towers, ITPL Main Road', 'Jun 2026', 25, 12640),
  customer('c17', 'Manav Trivedi', 'Whitefield', '8, Palm Meadows', 'Nov 2026', 3, 1120),
  customer('c18', 'Pallavi Naik', 'Indiranagar', '61, 80 Feet Road, Michael Palya', 'Dec 2026', 1, 342),
  customer('c19', 'Omkar Sawant', 'Koramangala', '14, Jyoti Nivas College Road', 'May 2026', 19, 7010, { blocked: true }),
  customer('c20', 'Trisha Biswas', 'Jayanagar', '22, South End Road', 'Aug 2026', 16, 6890),
];

export const riders = ['Manju', 'Salman', 'Ravi', 'Deepak', 'Anthony', 'Kiran', 'Basava', 'Gopal'];
