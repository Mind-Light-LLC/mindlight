import { cashBalanceDate } from '../../utils/cashAccountsModel';

export const accountDateLabel = (value: unknown): string => {
  const date = cashBalanceDate(value);
  return date ? `As of ${date}` : 'Balance date not recorded';
};
