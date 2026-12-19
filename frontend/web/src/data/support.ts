/** Support requests of the sample shopper. Same problems, statuses, numbers and messages as the admin dashboard. */
import { Clock3, CreditCard, MessageCircleQuestion, PackageMinus, PackageX, Shuffle } from 'lucide-react';
import type { OrderStatus } from './account';
import type { BadgeTone, IconType } from '@/zapkart';

export type ProblemType = 'missing' | 'wrong' | 'damaged' | 'late' | 'payment' | 'other';
export type RequestStatus = 'new' | 'progress' | 'waiting' | 'solved';

export interface RequestMessage { from: 'shopper' | 'team'; by: string; text: string; at: number; photos?: string[] }
export interface RequestLine { productId: string; packId: string; quantity: number }

export interface SupportRequest {
  id: string;
  orderId?: string;
  problem: ProblemType;
  status: RequestStatus;
  /** Affected items. */
  lines: RequestLine[];
  wants?: 'refund' | 'replacement';
  /** Where a refund of a cash order goes. */
  upi?: string;
  createdAt: number;
  /** How fast we promised to answer: "1 hour". */
  replyIn: string;
  /** The first message is what the shopper told us. */
  messages: RequestMessage[];
}

export const problemInfo: Record<ProblemType, { label: string; icon: IconType; /** Asks which items, and refund or replacement. */ items?: boolean }> = {
  missing: { label: 'Missing item', icon: PackageMinus, items: true },
  wrong: { label: 'Wrong item', icon: Shuffle, items: true },
  damaged: { label: 'Damaged or not fresh', icon: PackageX, items: true },
  late: { label: 'Late order', icon: Clock3 },
  payment: { label: 'Payment problem', icon: CreditCard },
  other: { label: 'Something else', icon: MessageCircleQuestion },
};

export const requestStatusInfo: Record<RequestStatus, { label: string; tone: BadgeTone }> = {
  new: { label: 'New', tone: 'warning' },
  progress: { label: 'In progress', tone: 'primary' },
  waiting: { label: 'Waiting for you', tone: 'warning' },
  solved: { label: 'Solved', tone: 'success' },
};

/** Items can only be wrong once they are here, and a cancelled order can't be late. */
export const problemsFor = (status: OrderStatus): ProblemType[] =>
  status === 'cancelled' ? ['payment', 'other'] : status === 'delivered' ? ['missing', 'wrong', 'damaged', 'late', 'payment', 'other'] : ['late', 'payment', 'other'];

/** 5 minutes while the order is coming, 1 hour after it arrived, 24 hours for anything else. */
export const replyTime = (status?: OrderStatus) => (!status || status === 'cancelled' ? '24 hours' : status === 'delivered' ? '1 hour' : '5 minutes');

const at = (day: number, h: number, m: number) => new Date(2026, 11, day, h, m).getTime();
const ME = 'Sneha Patil';
const photo = (id: string) => [`/images/products/${id}.webp`];

export const sampleRequests: SupportRequest[] = [
  { id: 'TK-1041', orderId: 'ZK-48334', problem: 'late', status: 'new', lines: [], createdAt: at(15, 11, 37), replyIn: '5 minutes', messages: [{ from: 'shopper', by: ME, text: 'My order is late. Where is it?', at: at(15, 11, 37) }] },
  {
    id: 'TK-1037', orderId: 'ZK-48328', problem: 'damaged', status: 'progress', lines: [{ productId: 'atta', packId: '10-kg', quantity: 1 }], wants: 'refund', createdAt: at(15, 11, 9), replyIn: '1 hour',
    messages: [
      { from: 'shopper', by: ME, text: 'One atta bag was torn. Half of the flour was in the delivery bag.', photos: photo('atta'), at: at(15, 11, 9) },
      { from: 'team', by: 'Meera Iyer', text: 'Sorry about that, Sneha. I have asked for your refund. You will hear from me soon.', at: at(15, 11, 20) },
    ],
  },
  {
    id: 'TK-1021', orderId: 'ZK-46825', problem: 'wrong', status: 'solved', lines: [{ productId: 'tea', packId: '250-g', quantity: 1 }], wants: 'refund', createdAt: at(13, 10, 0), replyIn: '1 hour',
    messages: [
      { from: 'shopper', by: ME, text: 'I ordered tea but got cookies.', photos: photo('cookies'), at: at(13, 10, 0) },
      { from: 'team', by: 'Meera Iyer', text: 'Sorry, Sneha. I have refunded the tea. You can keep the cookies.', at: at(13, 10, 35) },
    ],
  },
  /* Only on the website. The admin dashboard does not use these numbers. */
  {
    id: 'TK-1020', orderId: 'ZK-46510', problem: 'payment', status: 'waiting', lines: [], createdAt: at(12, 18, 30), replyIn: '24 hours',
    messages: [
      { from: 'shopper', by: ME, text: 'I cancelled this order but the money has not come back yet.', at: at(12, 18, 30) },
      { from: 'team', by: 'Kabir Sethi', text: 'Hi Sneha, we sent ₹451 to your card on 9 Dec. Can you look for it in your card statement and tell us if it is there?', at: at(12, 18, 52) },
    ],
  },
  {
    id: 'TK-1018', orderId: 'ZK-46702', problem: 'missing', status: 'solved', lines: [{ productId: 'bread', packId: '400-g', quantity: 1 }], wants: 'replacement', createdAt: at(11, 18, 45), replyIn: '1 hour',
    messages: [
      { from: 'shopper', by: ME, text: 'The bread was not in the bag.', at: at(11, 18, 45) },
      { from: 'team', by: 'Ira Chatterjee', text: 'Sorry, Sneha. A new one is on its way. You pay nothing.', at: at(11, 18, 52) },
      { from: 'shopper', by: ME, text: 'Got it, thank you.', at: at(11, 19, 10) },
    ],
  },
];
