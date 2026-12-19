import { createContext } from 'react';
import { START } from '@admin/data/clock';
import type { AdminDataValue } from './AdminData';
import type { AuthValue, SessionValue } from './Session';

/** Kept in their own file, so editing the data or session code while the app is open does not break the open page. */
export const AdminDataCtx = createContext<AdminDataValue | null>(null);
export const NowCtx = createContext(START);
export const AuthCtx = createContext<AuthValue | null>(null);
export const SessionCtx = createContext<SessionValue | null>(null);
