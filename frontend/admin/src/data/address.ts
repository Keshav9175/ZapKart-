import type { StoreAddress } from './types';

export const newAddress = (): StoreAddress => ({ building: '', street: '', area: '', landmark: '', pin: '', city: '', state: '' });

/** One line: "12, 8th Cross, Malleshwaram, Bengaluru, Karnataka 560003". */
export const addressText = (a: StoreAddress) => [a.building, a.street, a.landmark, a.area, a.city, `${a.state} ${a.pin}`].map((x) => x?.trim()).filter(Boolean).join(', ');

/** The first three digits of a PIN code tell the city. A sample list, a real PIN code service comes later. */
const cities: Record<string, [city: string, state: string]> = {
  110: ['New Delhi', 'Delhi'], 122: ['Gurugram', 'Haryana'], 160: ['Chandigarh', 'Chandigarh'], 201: ['Noida', 'Uttar Pradesh'], 226: ['Lucknow', 'Uttar Pradesh'], 302: ['Jaipur', 'Rajasthan'],
  380: ['Ahmedabad', 'Gujarat'], 395: ['Surat', 'Gujarat'], 400: ['Mumbai', 'Maharashtra'], 411: ['Pune', 'Maharashtra'], 440: ['Nagpur', 'Maharashtra'], 452: ['Indore', 'Madhya Pradesh'],
  500: ['Hyderabad', 'Telangana'], 530: ['Visakhapatnam', 'Andhra Pradesh'], 560: ['Bengaluru', 'Karnataka'], 570: ['Mysuru', 'Karnataka'], 600: ['Chennai', 'Tamil Nadu'], 641: ['Coimbatore', 'Tamil Nadu'],
  682: ['Kochi', 'Kerala'], 700: ['Kolkata', 'West Bengal'], 751: ['Bhubaneswar', 'Odisha'], 781: ['Guwahati', 'Assam'], 800: ['Patna', 'Bihar'],
};
const cityOf = (pin: string) => (pin.length === 6 ? cities[pin.slice(0, 3)] : undefined);

/** A full PIN code fills in the city and state. Changing it takes back what it filled in. */
export function withPin(a: StoreAddress, pin: string): StoreAddress {
  const found = cityOf(pin);
  if (found) return { ...a, pin, city: found[0], state: found[1] };
  const before = cityOf(a.pin);
  return before && a.city === before[0] ? { ...a, pin, city: '', state: '' } : { ...a, pin };
}

export const states = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];
