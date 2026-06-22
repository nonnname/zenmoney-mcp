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

export type ZenMoneyBudget = ZenMoneyEntity & {
  tag?: string | null;
  date?: string;
  user?: number;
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
  instrument?: ZenMoneyEntity[];
  company?: ZenMoneyEntity[];
  user?: ZenMoneyEntity[];
  account?: ZenMoneyAccount[];
  tag?: ZenMoneyTag[];
  merchant?: ZenMoneyMerchant[];
  budget?: ZenMoneyBudget[];
  reminder?: ZenMoneyEntity[];
  reminderMarker?: ZenMoneyEntity[];
  transaction?: ZenMoneyTransaction[];
  deletion?: ZenMoneyDeletion[];
};

export type ZenMoneySuggestRequest = Partial<ZenMoneyTransaction>;
export type ZenMoneySuggestResponse =
  | Partial<ZenMoneyTransaction>
  | Array<Partial<ZenMoneyTransaction>>;
