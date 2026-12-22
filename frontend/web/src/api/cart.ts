/** The logged-in shopper's saved cart. The API names a size by its database id; no prices are saved. */
import { authed } from './account';

export interface ApiCart {
  lines: { packId: number; quantity: number }[];
  couponCode: string | null;
}

export const getCart = () => authed<ApiCart>('/me/cart');
/** The whole cart, in place of the saved one. */
export const putCart = (cart: ApiCart) => authed<ApiCart>('/me/cart', { method: 'PUT', body: cart });
/** Right after log in: joins the guest's cart with the saved one. */
export const mergeCart = (cart: ApiCart) => authed<ApiCart>('/me/cart/merge', { method: 'POST', body: cart });
