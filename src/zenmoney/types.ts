export type ZenMoneyId = string | number;

export type ZenMoneyEntity = Record<string, unknown> & {
  id?: ZenMoneyId;
  changed?: number;
  deleted?: boolean;
  archive?: boolean;
};

export type ZenMoneyAccount = ZenMoneyEntity & {
  id: string;
  title?: string;
  type?: string;
  balance?: number | null;
  instrument?: number | null;
  archive?: boolean;
};

export type ZenMoneyTag = ZenMoneyEntity & {
  id: string;
  title?: string;
  parent?: string | null;
  archive?: boolean;
};

export type ZenMoneyMerchant = ZenMoneyEntity & {
  id: string;
  title?: string;
};

export type ZenMoneyInstrument = ZenMoneyEntity & {
  id: number;
  title?: string;
  shortTitle?: string;
  symbol?: string;
  rate?: number;
};

export type ZenMoneyCompany = ZenMoneyEntity & {
  id: number;
  title?: string;
  fullTitle?: string | null;
  www?: string | null;
  country?: string | number | null;
};

export type ZenMoneyUser = ZenMoneyEntity & {
  id: number;
  login?: string | null;
  currency?: number;
  parent?: number | null;
};

export type ZenMoneyBudget = ZenMoneyEntity & {
  changed?: number;
  user?: number;
  tag?: string | null;
  date?: string;
  income?: number;
  incomeLock?: boolean;
  outcome?: number;
  outcomeLock?: boolean;
};

export type ZenMoneyTransaction = ZenMoneyEntity & {
  id: string;
  date?: string;
  incomeAccount?: string;
  outcomeAccount?: string;
  tag?: string[] | null;
  merchant?: string | null;
  payee?: string | null;
  deleted?: boolean;
};

export type ZenMoneyReminder = ZenMoneyEntity & {
  id: string;
  user?: number;
  incomeInstrument?: number;
  incomeAccount?: string;
  income?: number;
  outcomeInstrument?: number;
  outcomeAccount?: string;
  outcome?: number;
  tag?: string[] | null;
  merchant?: string | null;
  payee?: string | null;
  comment?: string | null;
  interval?: "day" | "week" | "month" | "year" | null;
  step?: number | null;
  points?: number[] | null;
  startDate?: string;
  endDate?: string | null;
  notify?: boolean;
};

export type ZenMoneyReminderMarker = ZenMoneyEntity & {
  id: string;
  user?: number;
  incomeInstrument?: number;
  incomeAccount?: string;
  income?: number;
  outcomeInstrument?: number;
  outcomeAccount?: string;
  outcome?: number;
  tag?: string[] | null;
  merchant?: string | null;
  payee?: string | null;
  comment?: string | null;
  date?: string;
  reminder?: string;
  state?: "planned" | "processed" | "deleted";
  notify?: boolean;
};

export type ZenMoneyDeletion = {
  id: ZenMoneyId;
  object: string;
  stamp?: number;
  user?: number;
};

export type ZenMoneyDiff = Record<string, unknown> & {
  currentClientTimestamp?: number;
  serverTimestamp: number;
  forceFetch?: string[];
  instrument?: ZenMoneyInstrument[];
  company?: ZenMoneyCompany[];
  user?: ZenMoneyUser[];
  account?: ZenMoneyAccount[];
  tag?: ZenMoneyTag[];
  merchant?: ZenMoneyMerchant[];
  budget?: ZenMoneyBudget[];
  reminder?: ZenMoneyReminder[];
  reminderMarker?: ZenMoneyReminderMarker[];
  transaction?: ZenMoneyTransaction[];
  deletion?: ZenMoneyDeletion[];
};

export type ZenMoneySuggestRequest = Partial<ZenMoneyTransaction>;
export type ZenMoneySuggestResponse =
  | Partial<ZenMoneyTransaction>
  | Array<Partial<ZenMoneyTransaction>>;
