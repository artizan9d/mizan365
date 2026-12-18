import {
  monthSummary,
  monthlyDuesForecast,
  monthlySeries,
  lastMonthKeys,
  portfolioTotals,
  accountsOverview,
} from './calc';
import { monthKeyOf, shiftMonth, todayIso, type LedgerData, type SavingsGoal } from './ledger';

const money = (value: number) => Math.round(value * 100) / 100;

export function annualReport(data: LedgerData, year: number) {
  const months = monthlySeries(data.transactions, lastMonthKeys(12, year + '-12'), data.accounts);
  const income = money(months.reduce((n, m) => n + m.income, 0));
  const expense = money(months.reduce((n, m) => n + m.expense, 0));
  return {
    months,
    income,
    expense,
    net: money(income - expense),
    rate: income > 0 ? (income - expense) / income : null,
  };
}

export function outlook(data: LedgerData, current = monthKeyOf(todayIso())) {
  const history = lastMonthKeys(3, shiftMonth(current, -1))
    .map((key) => monthSummary(data.transactions, key, data.accounts))
    .filter((m) => m.income || m.expense);
  const average = (field: 'income' | 'expense') =>
    history.length ? money(history.reduce((sum, m) => sum + m[field], 0) / history.length) : 0;
  const liquidity = portfolioTotals(accountsOverview(data, current)).liquidity;
  const averageExpense = average('expense');
  return {
    historyCount: history.length,
    averageIncome: average('income'),
    averageExpense,
    coverage: averageExpense > 0 ? Math.max(0, liquidity) / averageExpense : null,
    upcoming: monthlyDuesForecast(data, 3, shiftMonth(current, 1)),
  };
}

export function validGoal(goal: SavingsGoal) {
  return (
    typeof goal?.id === 'string' &&
    !!goal.id &&
    typeof goal.name === 'string' &&
    !!goal.name.trim() &&
    Number.isFinite(goal.target) &&
    goal.target > 0 &&
    Number.isFinite(goal.saved) &&
    goal.saved >= 0 &&
    typeof goal.deadline === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(goal.deadline)
  );
}

export function goalPlan(goal: SavingsGoal, current = monthKeyOf(todayIso())) {
  const [y, m] = goal.deadline.split('-').map(Number);
  const [cy, cm] = current.split('-').map(Number);
  const months = (y - cy) * 12 + m - cm + 1;
  const left = Math.max(0, Math.round((goal.target - goal.saved) * 100));
  return {
    remaining: left / 100,
    progress: Math.min(100, (100 * goal.saved) / goal.target),
    monthly: months > 0 ? Math.ceil(left / months) / 100 : null,
  };
}
