import { z } from 'zod';

const lat = z.number().min(-90, 'Not a place on the map').max(90, 'Not a place on the map').meta({ example: 12.9719 });
const lng = z.number().min(-180, 'Not a place on the map').max(180, 'Not a place on the map').meta({ example: 77.6412 });

export const placeSearchSchema = z.object({
  q: z.string({ error: 'Type an area, a building or a pincode' }).trim().min(3, 'Type at least 3 letters').max(100, 'Use at most 100 characters')
    .meta({ description: 'An area, building, street or PIN code in India.', example: 'Domlur, Bengaluru' }),
});

export const placeListSchema = z.object({
  places: z.array(z.object({
    id: z.string().meta({ description: 'Google’s id for the place.', example: 'ChIJkQN3GKQWrjsRNhBQJrhGD7U' }),
    label: z.string().meta({ example: 'Domlur' }),
    line: z.string().meta({ example: 'Bengaluru, Karnataka, India' }),
  })),
});

export const placeIdSchema = z.string().regex(/^[\w-]{10,300}$/, 'This is not a place id');

export const pincodeSchema = z.string().regex(/^[1-9]\d{5}$/, 'Type a 6-digit pincode');

export const pinSchema = z.object({ lat, lng });

export const pinAddressSchema = z.object({
  street: z.string().meta({ description: 'Empty when Google doesn’t know the street’s name. The shopper types it.', example: '12th Main Road' }),
  area: z.string().meta({ example: 'Indiranagar' }),
  city: z.string().meta({ example: 'Bengaluru' }),
  pincode: z.string().meta({ example: '560038' }),
});

export type Pin = z.infer<typeof pinSchema>;
export type PinAddress = z.infer<typeof pinAddressSchema>;
export type PlaceList = z.infer<typeof placeListSchema>;
