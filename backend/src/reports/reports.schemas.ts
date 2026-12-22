import { z } from 'zod';

const dayTotalsSchema = z.object({
  orders: z.number().int().meta({ description: 'Orders placed that day, not cancelled.' }),
  sales: z.number().int().meta({ description: 'What those orders came to (what shoppers pay). Paise.' }),
  cancelled: z.number().int().meta({ description: 'Orders placed that day and cancelled.' }),
  minutes: z.number().nullable().meta({ description: 'Average minutes from order to door, delivered orders only. null = none delivered.' }),
});

export const dailyReportSchema = z.object({
  days: z.array(z.string()).meta({ description: 'India days, oldest first. Today is left out: reports use full days.', example: ['2026-12-21'] }),
  stores: z.array(z.object({
    storeId: z.string().meta({ example: 'indiranagar' }),
    days: z.array(dayTotalsSchema).meta({ description: 'One per day in `days`, in the same order.' }),
  })),
});
export type DailyReport = z.infer<typeof dailyReportSchema>;

export const lastWeekSchema = z.object({
  stores: z.array(z.object({
    storeId: z.string(),
    orders: z.number().int(), sales: z.number().int(), cancelled: z.number().int(), minutes: z.number().nullable(),
  })).meta({ description: 'The same weekday last week, from midnight up to this time of day, for Home’s “vs last week”.' }),
});

export const dailyQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(60).meta({ description: 'How many full days back.', example: 60 }),
});
